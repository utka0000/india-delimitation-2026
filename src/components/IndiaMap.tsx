import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import topo from '../data/india.topo.json';

export interface PcProps { st: string; no: number; name: string; res: 'GEN' | 'SC' | 'ST' }
export type PcFeature = Feature<Polygon | MultiPolygon, PcProps>;

const T = topo as unknown as Topology<{ pcs: GeometryCollection<PcProps>; states: GeometryCollection<{ st: string }> }>;
export const PCS = (feature(T, T.objects.pcs) as unknown as FeatureCollection<Polygon | MultiPolygon, PcProps>).features as PcFeature[];
export const STATE_BORDERS = mesh(T, T.objects.states);
const STATE_SHAPES = (feature(T, T.objects.states) as unknown as FeatureCollection<Polygon | MultiPolygon, { st: string }>).features;
// DataMeet's state layer predates the J&K / Ladakh split, so those two are outlined from their PCs.
export const outlineOf = (st: string) => (st === 'JK' || st === 'LA' ? PCS.filter((f) => f.properties.st === st) : STATE_SHAPES.filter((f) => f.properties.st === st));

export const BASEMAP = (import.meta as unknown as { env: Record<string, string> }).env?.VITE_BASEMAP_URL;

export const groups = new Map<string, Set<L.Map>>();
const locks = new Map<string, number>();
/** Keep every map in a sync group on the same view; programmatic moves briefly lock echoing. */
export function attachSync(m: L.Map, group: string) {
  if (!groups.has(group)) groups.set(group, new Set());
  groups.get(group)!.add(m);
  m.on('moveend', () => {
    if (Date.now() < (locks.get(group) ?? 0)) return;
    locks.set(group, Date.now() + 150);
    for (const o of groups.get(group)!) if (o !== m) o.setView(m.getCenter(), m.getZoom(), { animate: false });
  });
  return () => groups.get(group)?.delete(m);
}
/** Fit a map (and, through the lock, not its peers: each peer fits itself to the same bounds). */
export function fitLocked(m: L.Map, b: L.LatLngBounds, group?: string) {
  if (group) locks.set(group, Date.now() + 400);
  m.fitBounds(b, { padding: [14, 14], animate: false, maxZoom: 9 });
}

interface Props {
  focus?: string; // state code to zoom to; '' = all India
  syncGroup?: string;
  label?: string;
  fill: (p: PcProps) => string;
  tooltip: (p: PcProps) => string;
  selected: string;
  onSelect: (st: string) => void;
  dim: (p: PcProps) => boolean;
}

export default function IndiaMap({ fill, tooltip, selected, onSelect, dim, focus = '', syncGroup, label }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const layer = useRef<L.GeoJSON | null>(null);
  const map = useRef<L.Map | null>(null);
  const cb = useRef({ fill, tooltip, onSelect, selected, dim });
  cb.current = { fill, tooltip, onSelect, selected, dim };

  useEffect(() => {
    const m = L.map(el.current!, { zoomSnap: 0.25, attributionControl: !!BASEMAP, zoomControl: false, minZoom: 3.5, maxZoom: 10 });
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    if (BASEMAP) L.tileLayer(BASEMAP, { attribution: '© OpenStreetMap contributors' }).addTo(m);
    const renderer = L.svg({ padding: 0.5 });
    const style = (f?: PcFeature): L.PathOptions => {
      const p = f!.properties;
      const on = cb.current.selected === p.st;
      return { renderer, color: '#ffffff', weight: 0.4, fillColor: cb.current.fill(p), fillOpacity: cb.current.dim(p) ? 0.18 : on ? 1 : 0.92 };
    };
    layer.current = L.geoJSON({ type: 'FeatureCollection', features: PCS } as never, {
      style: style as L.StyleFunction,
      onEachFeature: (f: PcFeature, lyr) => {
        lyr.bindTooltip(() => cb.current.tooltip(f.properties), { sticky: true, className: 'pc-tip', direction: 'top', offset: [0, -8] });
        lyr.on('mouseover', () => (lyr as L.Path).setStyle({ weight: 2, color: '#111' }));
        lyr.on('mouseout', () => (lyr as L.Path).setStyle({ weight: 0.4, color: '#ffffff' }));
        lyr.on('click', () => cb.current.onSelect(f.properties.st));
      },
    }).addTo(m);
    L.geoJSON(STATE_BORDERS as never, { interactive: false, style: { color: '#111', weight: 1, opacity: 0.8, fill: false } }).addTo(m);
    m.fitBounds(layer.current.getBounds(), { padding: [6, 6] });
    map.current = m;
    const unsync = syncGroup ? attachSync(m, syncGroup) : () => {};
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current!);
    return () => { ro.disconnect(); unsync(); m.remove(); };
  }, [syncGroup]);

  useEffect(() => {
    layer.current?.setStyle(((f: PcFeature) => {
      const p = f.properties; const on = selected === p.st;
      return { fillColor: fill(p), fillOpacity: dim(p) ? 0.18 : on ? 1 : 0.92 };
    }) as L.StyleFunction);
  }, [fill, selected, dim]);

  // outline of selected state
  const sel = useMemo(() => outlineOf(selected), [selected]);
  useEffect(() => {
    if (!map.current || !sel.length) return;
    const g = L.geoJSON({ type: 'FeatureCollection', features: sel } as never, { interactive: false, style: { color: '#0f1114', weight: 3, fill: false } }).addTo(map.current);
    return () => { g.remove(); };
  }, [sel]);

  // zoom to the focused state (or back to all India)
  useEffect(() => {
    const m = map.current; if (!m || !layer.current) return;
    const b = focus ? L.geoJSON({ type: 'FeatureCollection', features: outlineOf(focus) } as never).getBounds() : layer.current.getBounds();
    fitLocked(m, b, syncGroup);
  }, [focus]);

  return (
    <>
      <div ref={el} className="absolute inset-0" role="img" aria-label={`Map of India's 543 current Lok Sabha constituencies${label ? `: ${label}` : ''}`} />
      {label && <div className="pointer-events-none absolute left-2 top-2 z-[500] max-w-[85%] rounded-lg bg-white/95 px-2.5 py-1 text-[13px] font-semibold leading-tight shadow-sm">{label}</div>}
    </>
  );
}


import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { mesh } from 'topojson-client';
import { ACS, AT, ProjPC, StatePlan } from '../engine/projected';
import { BASEMAP, PCS, STATE_BORDERS, attachSync, fitLocked, outlineOf } from './IndiaMap';

interface Props {
  plans: Record<string, StatePlan>;
  fillPc: (st: string, pc: ProjPC | null) => string;
  tooltipAc: (acIdx: number, pc: ProjPC | null) => string;
  tooltipState: (st: string) => string;
  selected: string;
  onSelect: (st: string) => void;
  focus?: string;
  syncGroup?: string;
  label?: string;
}

/** Projected Lok Sabha boundaries: real ACs grouped into projected PCs, drawn on a canvas. */
export default function ProjMap({ plans, fillPc, tooltipAc, tooltipState, selected, onSelect, focus = '', syncGroup, label }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const acLayer = useRef<L.GeoJSON | null>(null);
  const pcLayer = useRef<L.GeoJSON | null>(null);
  const borderLayer = useRef<L.GeoJSON | null>(null);
  const pcOf = useMemo(() => {
    const m: (ProjPC | null)[] = new Array(ACS.length).fill(null);
    Object.values(plans).forEach((pl) => pl.drawn && pl.pcs.forEach((p) => p.acs.forEach((a) => (m[a] = p))));
    return m;
  }, [plans]);
  const cb = useRef({ fillPc, tooltipAc, tooltipState, onSelect, pcOf, plans });
  cb.current = { fillPc, tooltipAc, tooltipState, onSelect, pcOf, plans };
  const drawnStates = useMemo(() => new Set(Object.values(plans).filter((p) => p.drawn).map((p) => p.st)), [plans]);

  useEffect(() => {
    const m = L.map(el.current!, { zoomSnap: 0.25, attributionControl: !!BASEMAP, zoomControl: false, minZoom: 3.5, maxZoom: 10 });
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    if (BASEMAP) L.tileLayer(BASEMAP, { attribution: '© OpenStreetMap contributors' }).addTo(m);
    const renderer = L.canvas({ padding: 0.3, tolerance: 2 });
    // ACs (projected PCs are groups of these)
    acLayer.current = L.geoJSON({ type: 'FeatureCollection', features: ACS } as never, {
      style: () => ({ renderer, stroke: false, fillOpacity: 0.95, fillColor: '#ddd' }),
      onEachFeature: (f, lyr) => {
        const i = ACS.indexOf(f as never);
        lyr.bindTooltip(() => cb.current.tooltipAc(i, cb.current.pcOf[i]), { sticky: true, className: 'pc-tip', direction: 'top', offset: [0, -8] });
        lyr.on('click', () => cb.current.onSelect(ACS[i].properties.st));
      },
    } as L.GeoJSONOptions).addTo(m);
    // States/UTs with no AC units (or too few) keep their current PC outline
    pcLayer.current = L.geoJSON({ type: 'FeatureCollection', features: PCS } as never, {
      style: () => ({ renderer, color: '#fff', weight: 0.6, fillOpacity: 0, opacity: 0 }),
      onEachFeature: (f, lyr) => {
        const st = (f.properties as { st: string }).st;
        lyr.bindTooltip(() => cb.current.tooltipState(st), { sticky: true, className: 'pc-tip', direction: 'top', offset: [0, -8] });
        lyr.on('click', () => cb.current.onSelect(st));
      },
    } as L.GeoJSONOptions).addTo(m);
    L.geoJSON(STATE_BORDERS as never, { interactive: false, style: { renderer, color: '#111', weight: 1, opacity: 0.8, fill: false } } as L.GeoJSONOptions).addTo(m);
    m.fitBounds(L.geoJSON({ type: 'FeatureCollection', features: PCS } as never).getBounds(), { padding: [6, 6] });
    map.current = m;
    const unsync = syncGroup ? attachSync(m, syncGroup) : () => {};
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current!);
    return () => { ro.disconnect(); unsync(); m.remove(); };
  }, [syncGroup]);

  // fills
  useEffect(() => {
    acLayer.current?.setStyle(((f: (typeof ACS)[number]) => {
      const i = ACS.indexOf(f); const st = f.properties.st;
      const on = drawnStates.has(st);
      return { fillColor: on ? fillPc(st, pcOf[i]) : '#000', fillOpacity: on ? (st === selected ? 1 : 0.93) : 0 };
    }) as L.StyleFunction);
    pcLayer.current?.setStyle(((f: (typeof PCS)[number]) => {
      const st = f.properties.st; const on = !drawnStates.has(st);
      return { fillColor: fillPc(st, null), fillOpacity: on ? 0.93 : 0, opacity: on ? 0.9 : 0 };
    }) as L.StyleFunction);
    // keep the fallback layer from stealing hover/click on drawn states
    pcLayer.current?.eachLayer((l) => {
      const st = ((l as L.GeoJSON).feature as { properties: { st: string } }).properties.st;
      const path = (l as unknown as { _path?: SVGElement }); void path;
      (l as L.Path).options.interactive = !drawnStates.has(st);
    });
  }, [fillPc, pcOf, drawnStates, selected]);

  // projected PC borders = AC edges where the two sides belong to different projected PCs
  useEffect(() => {
    const m = map.current; if (!m) return;
    borderLayer.current?.remove();
    const g = mesh(AT as never, AT.objects.acs as never, ((a: { id?: number; properties: { st: string } }, b: { id?: number }) => {
      if (a === b) return false;
      const ia = a.id as number, ib = b.id as number;
      return pcOf[ia] !== pcOf[ib] && !!(pcOf[ia] || pcOf[ib]);
    }) as never);
    borderLayer.current = L.geoJSON(g as never, { interactive: false, style: { color: '#ffffff', weight: 1.3, opacity: 0.95 } }).addTo(m);
  }, [pcOf]);

  // selected-state outline and zoom
  useEffect(() => {
    if (!map.current || !selected) return;
    const g = L.geoJSON({ type: 'FeatureCollection', features: outlineOf(selected) } as never, { interactive: false, style: { color: '#0f1114', weight: 3, fill: false } }).addTo(map.current);
    return () => { g.remove(); };
  }, [selected]);
  useEffect(() => {
    const m = map.current; if (!m) return;
    const b = focus ? L.geoJSON({ type: 'FeatureCollection', features: outlineOf(focus) } as never).getBounds() : L.geoJSON({ type: 'FeatureCollection', features: PCS } as never).getBounds();
    fitLocked(m, b, syncGroup);
  }, [focus]);

  return (
    <>
      <div ref={el} className="absolute inset-0" role="img" aria-label={`Map of projected Lok Sabha constituencies${label ? `: ${label}` : ''}`} />
      {label && <div className="pointer-events-none absolute left-2 top-2 z-[500] max-w-[85%] rounded-lg bg-white/95 px-2.5 py-1 text-[13px] font-semibold leading-tight shadow-sm">{label}</div>}
    </>
  );
}

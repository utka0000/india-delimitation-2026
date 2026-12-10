// Builds src/data/acs.topo.json: DataMeet Assembly Constituencies (CC BY 2.5 India), used as the
// building blocks for projected Lok Sabha seats. Each AC is assigned to a State/UT and to the current
// PC that contains its interior point (this fixes the file's AP/Telangana and J&K/Ladakh labels).
// Usage: node scripts/prep-acs.mjs path/to/ac.geojson path/to/india_pc_2019_simplified.geojson
import { readFileSync, writeFileSync } from 'fs';
import { topology } from 'topojson-server';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { quantize, feature } from 'topojson-client';
import { pointOnFeature, booleanPointInPolygon, bbox, distance, centroid } from '@turf/turf';

const ac = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const pcTopo = JSON.parse(readFileSync(new URL('../src/data/india.topo.json', import.meta.url), 'utf8'));
const pcs = feature(pcTopo, pcTopo.objects.pcs).features.map((f) => ({ f, b: bbox(f), c: centroid(f) }));
const NAME = { NAGALAND: 'NL', ASSAM: 'AS', 'JAMMU & KASHMIR': 'JK', KERALA: 'KL', 'TAMIL NADU': 'TN', 'WEST BENGAL': 'WB', 'ANDHRA PRADESH': 'AP', 'ARUNACHAL PRADESH': 'AR', BIHAR: 'BR', CHHATTISGARH: 'CG', DELHI: 'DL', GOA: 'GA', GUJARAT: 'GJ', HARYANA: 'HR', 'HIMACHAL PRADESH': 'HP', JHARKHAND: 'JH', KARNATAKA: 'KA', 'MADHYA PRADESH': 'MP', MAHARASHTRA: 'MH', MANIPUR: 'MN', MEGHALAYA: 'ML', MIZORAM: 'MZ', ORISSA: 'OD', PUDUCHERRY: 'PY', PUNJAB: 'PB', RAJASTHAN: 'RJ', SIKKIM: 'SK', TRIPURA: 'TR', UTTARKHAND: 'UK', 'UTTAR PRADESH': 'UP' };
let miss = 0;
ac.features = ac.features.map((f, i) => {
  const pt = pointOnFeature(f);
  const [x, y] = pt.geometry.coordinates;
  let hit = pcs.find(({ f: p, b }) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && booleanPointInPolygon(pt, p));
  if (!hit) { miss++; hit = pcs.reduce((a, p) => (distance(pt, p.c) < distance(pt, a.c) ? p : a)); }
  const p = hit.f.properties;
  // trust the file's state name except where it predates a split (AP/Telangana, J&K/Ladakh)
  const own = NAME[f.properties.ST_NAME];
  const st = own === 'AP' ? (p.st === 'TG' ? 'TG' : 'AP') : own === 'JK' ? (p.st === 'LA' ? 'LA' : 'JK') : own ?? p.st;
  return { type: 'Feature', id: i, properties: { st, ac: f.properties.AC_NO, name: f.properties.AC_NAME || `AC ${f.properties.AC_NO}`, d: f.properties.DIST_NAME || '', pc: p.no, res: p.res }, geometry: f.geometry };
});
let t = topology({ acs: ac }, 1e6);
t = presimplify(t);
// quantile(t, p) keeps roughly the top p share of points by visual importance
t = quantize(simplify(t, quantile(t, 0.1)), 4e4);
writeFileSync(new URL('../src/data/acs.topo.json', import.meta.url), JSON.stringify(t));
const c = {};
ac.features.forEach((f) => (c[f.properties.st] = (c[f.properties.st] || 0) + 1));
console.log('acs', ac.features.length, 'fallback-assigned', miss, c);

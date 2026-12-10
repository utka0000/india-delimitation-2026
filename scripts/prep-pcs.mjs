// Builds src/data/india.topo.json from DataMeet's india_pc_2019_simplified.geojson (MIT licence).
// and DataMeet's website/docs/data/geojson/states.geojson (state borders, MIT licence).
// Usage: node scripts/prep-pcs.mjs path/to/india_pc_2019_simplified.geojson path/to/states.geojson
import { readFileSync, writeFileSync } from 'fs';
import { topology } from 'topojson-server';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { quantize } from 'topojson-client';

const ST = { 'Orissa': 'OD', 'Odisha': 'OD', 'Himachal Pradesh': 'HP', 'Punjab': 'PB', 'Uttarakhand': 'UK', 'Haryana': 'HR', 'Delhi': 'DL', 'Rajasthan': 'RJ', 'Uttar Pradesh': 'UP', 'Bihar': 'BR', 'Sikkim': 'SK', 'Arunachal Pradesh': 'AR', 'Nagaland': 'NL', 'Manipur': 'MN', 'Mizoram': 'MZ', 'Tripura': 'TR', 'Meghalaya': 'ML', 'Assam': 'AS', 'West Bengal': 'WB', 'Chhattisgarh': 'CG', 'Madhya Pradesh': 'MP', 'Gujarat': 'GJ', 'Maharashtra': 'MH', 'Telangana': 'TG', 'Andhra Pradesh': 'AP', 'Karnataka': 'KA', 'Kerala': 'KL', 'Goa': 'GA', 'Tamil Nadu': 'TN', 'Puducherry': 'PY', 'Chandigarh': 'CH', 'Daman & Diu': 'DD', 'Dadra & Nagar Haveli': 'DD', 'Andaman & Nicobar': 'AN', 'Lakshadweep': 'LD', 'Jammu & Kashmir': 'JK', 'Jharkhand': 'JH' };
const g = JSON.parse(readFileSync(process.argv[2], 'utf8'));
g.features = g.features.map((f) => {
  const p = f.properties;
  let st = ST[p.st_name];
  if (!st) throw new Error('unknown state ' + p.st_name);
  if (p.pc_name === 'Ladakh') st = 'LA';
  // DataMeet leaves these two ST seats untagged; the 2008 Order reserves them for ST.
  if (p.st_name === 'Dadra & Nagar Haveli' || p.st_name === 'Lakshadweep') p.pc_category = 'ST';
  return { type: 'Feature', properties: { st, no: p.pc_no, name: p.pc_name, res: p.pc_category || 'GEN' }, geometry: f.geometry };
});
const STN = { 'Andaman & Nicobar Island': 'AN', 'Arunanchal Pradesh': 'AR', 'Dadara & Nagar Havelli': 'DD', 'NCT of Delhi': 'DL', ...ST };
const s = JSON.parse(readFileSync(process.argv[3], 'utf8'));
s.features = s.features.map((f) => {
  const st = STN[f.properties.ST_NM];
  if (!st) throw new Error('unknown state ' + f.properties.ST_NM);
  return { type: 'Feature', properties: { st }, geometry: f.geometry };
});
let t = topology({ pcs: g, states: s }, 1e5);
t = presimplify(t);
// quantile(t, p) keeps roughly the top p share of points by visual importance
t = quantize(simplify(t, quantile(t, 0.12)), 3e4);
writeFileSync(new URL('../src/data/india.topo.json', import.meta.url), JSON.stringify(t));
console.log('features', g.features.length);

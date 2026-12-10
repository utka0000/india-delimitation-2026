import type { Feature, Polygon, MultiPolygon } from 'geojson';

export type Res = 'GEN' | 'SC' | 'ST';

/** One atomic building block (an Assembly Constituency, or a district/ADM3 unit). */
export interface Unit {
  idx: number;
  st_code: string;
  st_name: string;
  ac_code: string;
  pc_code: string; // current PC membership (from data or synthetic)
  name: string;
  district: string;
  pop: number;
  sc: number;
  st: number;
  current_res: Res;
  geom: Feature<Polygon | MultiPolygon>;
  cx: number; // centroid lon
  cy: number; // centroid lat
  areaKm2: number;
  nbrs: number[];
}

export interface Dataset {
  id: string;
  label: string;
  st_code: string;
  st_name: string;
  synthetic: boolean;
  units: Unit[];
  outline?: [number, number][];
  /** notes about the source, shown in the UI */
  note: string;
}

export interface PC {
  id: number;
  code: string;
  name: string;
  units: number[];
  pop: number;
  sc: number;
  st: number;
  scPct: number;
  stPct: number;
  variance: number; // (pop - target) / target
  res: Res;
  women: boolean;
  pp: number; // Polsby-Popper 0..1
  contiguous: boolean;
  holes: number;
  districts: string[];
  nbrs: number[];
  geom: Feature<Polygon | MultiPolygon> | null;
  cx: number;
  cy: number;
}

export interface Plan {
  seats: number;
  target: number;
  pcs: PC[];
  assign: Int32Array;
  minUnits: number;
  maxUnits: number;
  tolerance: number;
  withinTol: number;
  maxDev: number;
  meanPP: number;
  splitDistricts: number;
  allContiguous: boolean;
  nSc: number;
  nSt: number;
  nWomen: number;
  runtimeMs: number;
  objective: number;
}

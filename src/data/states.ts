/**
 * Built-in State / UT reference table (28 States + 8 UTs).
 *
 * Sources & caveats (read before using for anything official):
 *  - cur_pc, cur_sc, cur_st, cur_ac: Lok Sabha / Assembly seats and SC/ST reservations
 *    as fixed by the Delimitation Order 2008 (AP/Telangana split per the 2014 Act,
 *    J&K Assembly per the 2022 J&K delimitation). Ladakh and other UTs without a
 *    legislature have 0 ACs.
 *  - pop_2011, sc_2011, st_2011: Census of India 2011 Primary Census Abstract,
 *    rounded/transcribed from memory and aggregated to present-day units
 *    (AP/Telangana and J&K/Ladakh splits are approximate). VERIFY against
 *    censusindia.gov.in before publishing numbers.
 *  - pop_proj: ILLUSTRATIVE ~2026/27 population estimates used only as a proxy for a
 *    "2027 Census" in the population-based comparison. Placeholder values, not official.
 */
export type Region = 'North' | 'South' | 'East' | 'West' | 'Northeast' | 'Central';

export interface StateRow {
  code: string;
  name: string;
  type: 'State' | 'UT';
  region: Region;
  /** true when the state is part of the "North vs South" comparison groups */
  bloc?: 'North' | 'South';
  cur_pc: number;
  cur_sc: number;
  cur_st: number;
  cur_ac: number;
  pop_2011: number;
  sc_2011: number;
  st_2011: number;
  pop_proj: number;
  /** tile-cartogram position (column, row) */
  tile: [number, number];
}

export const STATES: StateRow[] = [
  { code: 'JK', name: 'Jammu & Kashmir', type: 'UT', region: 'North', cur_pc: 5, cur_sc: 0, cur_st: 0, cur_ac: 90, pop_2011: 12267013, sc_2011: 924991, st_2011: 1275106, pop_proj: 14000000, tile: [2, 0] },
  { code: 'LA', name: 'Ladakh', type: 'UT', region: 'North', cur_pc: 1, cur_sc: 0, cur_st: 0, cur_ac: 0, pop_2011: 274289, sc_2011: 0, st_2011: 218193, pop_proj: 300000, tile: [3, 0] },
  { code: 'HP', name: 'Himachal Pradesh', type: 'State', region: 'North', bloc: 'North', cur_pc: 4, cur_sc: 1, cur_st: 0, cur_ac: 68, pop_2011: 6864602, sc_2011: 1729252, st_2011: 392126, pop_proj: 7500000, tile: [3, 1] },
  { code: 'PB', name: 'Punjab', type: 'State', region: 'North', cur_pc: 13, cur_sc: 4, cur_st: 0, cur_ac: 117, pop_2011: 27743338, sc_2011: 8860179, st_2011: 0, pop_proj: 31000000, tile: [2, 1] },
  { code: 'CH', name: 'Chandigarh', type: 'UT', region: 'North', cur_pc: 1, cur_sc: 0, cur_st: 0, cur_ac: 0, pop_2011: 1055450, sc_2011: 199086, st_2011: 0, pop_proj: 1250000, tile: [2, 2] },
  { code: 'UK', name: 'Uttarakhand', type: 'State', region: 'North', bloc: 'North', cur_pc: 5, cur_sc: 1, cur_st: 0, cur_ac: 70, pop_2011: 10086292, sc_2011: 1892516, st_2011: 291903, pop_proj: 11800000, tile: [4, 2] },
  { code: 'HR', name: 'Haryana', type: 'State', region: 'North', bloc: 'North', cur_pc: 10, cur_sc: 2, cur_st: 0, cur_ac: 90, pop_2011: 25351462, sc_2011: 5113615, st_2011: 0, pop_proj: 30500000, tile: [3, 2] },
  { code: 'DL', name: 'Delhi', type: 'UT', region: 'North', bloc: 'North', cur_pc: 7, cur_sc: 1, cur_st: 0, cur_ac: 70, pop_2011: 16787941, sc_2011: 2812309, st_2011: 0, pop_proj: 22000000, tile: [3, 3] },
  { code: 'RJ', name: 'Rajasthan', type: 'State', region: 'North', bloc: 'North', cur_pc: 25, cur_sc: 4, cur_st: 3, cur_ac: 200, pop_2011: 68548437, sc_2011: 12221593, st_2011: 9238534, pop_proj: 81000000, tile: [2, 3] },
  { code: 'UP', name: 'Uttar Pradesh', type: 'State', region: 'North', bloc: 'North', cur_pc: 80, cur_sc: 17, cur_st: 0, cur_ac: 403, pop_2011: 199812341, sc_2011: 41357608, st_2011: 1134273, pop_proj: 241000000, tile: [4, 3] },
  { code: 'BR', name: 'Bihar', type: 'State', region: 'East', bloc: 'North', cur_pc: 40, cur_sc: 6, cur_st: 0, cur_ac: 243, pop_2011: 104099452, sc_2011: 16567325, st_2011: 1336573, pop_proj: 130000000, tile: [5, 3] },
  { code: 'SK', name: 'Sikkim', type: 'State', region: 'Northeast', cur_pc: 1, cur_sc: 0, cur_st: 0, cur_ac: 32, pop_2011: 610577, sc_2011: 28275, st_2011: 206360, pop_proj: 690000, tile: [6, 2] },
  { code: 'AR', name: 'Arunachal Pradesh', type: 'State', region: 'Northeast', cur_pc: 2, cur_sc: 0, cur_st: 0, cur_ac: 60, pop_2011: 1383727, sc_2011: 0, st_2011: 951821, pop_proj: 1600000, tile: [8, 2] },
  { code: 'AS', name: 'Assam', type: 'State', region: 'Northeast', cur_pc: 14, cur_sc: 1, cur_st: 2, cur_ac: 126, pop_2011: 31205576, sc_2011: 2231321, st_2011: 3884371, pop_proj: 36000000, tile: [7, 3] },
  { code: 'NL', name: 'Nagaland', type: 'State', region: 'Northeast', cur_pc: 1, cur_sc: 0, cur_st: 0, cur_ac: 60, pop_2011: 1978502, sc_2011: 0, st_2011: 1710973, pop_proj: 2250000, tile: [8, 3] },
  { code: 'ML', name: 'Meghalaya', type: 'State', region: 'Northeast', cur_pc: 2, cur_sc: 0, cur_st: 2, cur_ac: 60, pop_2011: 2966889, sc_2011: 17355, st_2011: 2555861, pop_proj: 3400000, tile: [7, 4] },
  { code: 'MN', name: 'Manipur', type: 'State', region: 'Northeast', cur_pc: 2, cur_sc: 0, cur_st: 1, cur_ac: 60, pop_2011: 2855794, sc_2011: 97328, st_2011: 1167422, pop_proj: 3300000, tile: [8, 4] },
  { code: 'TR', name: 'Tripura', type: 'State', region: 'Northeast', cur_pc: 2, cur_sc: 0, cur_st: 1, cur_ac: 60, pop_2011: 3673917, sc_2011: 654918, st_2011: 1166813, pop_proj: 4200000, tile: [7, 5] },
  { code: 'MZ', name: 'Mizoram', type: 'State', region: 'Northeast', cur_pc: 1, cur_sc: 0, cur_st: 1, cur_ac: 40, pop_2011: 1097206, sc_2011: 1218, st_2011: 1036115, pop_proj: 1250000, tile: [8, 5] },
  { code: 'WB', name: 'West Bengal', type: 'State', region: 'East', cur_pc: 42, cur_sc: 10, cur_st: 2, cur_ac: 294, pop_2011: 91276115, sc_2011: 21463270, st_2011: 5296953, pop_proj: 100000000, tile: [6, 3] },
  { code: 'JH', name: 'Jharkhand', type: 'State', region: 'East', bloc: 'North', cur_pc: 14, cur_sc: 1, cur_st: 5, cur_ac: 81, pop_2011: 32988134, sc_2011: 3985644, st_2011: 8645042, pop_proj: 40000000, tile: [5, 4] },
  { code: 'OD', name: 'Odisha', type: 'State', region: 'East', cur_pc: 21, cur_sc: 3, cur_st: 5, cur_ac: 147, pop_2011: 41974218, sc_2011: 7188463, st_2011: 9590756, pop_proj: 46000000, tile: [5, 5] },
  { code: 'GJ', name: 'Gujarat', type: 'State', region: 'West', cur_pc: 26, cur_sc: 2, cur_st: 4, cur_ac: 182, pop_2011: 60439692, sc_2011: 4074447, st_2011: 8917174, pop_proj: 72000000, tile: [1, 4] },
  { code: 'MP', name: 'Madhya Pradesh', type: 'State', region: 'Central', bloc: 'North', cur_pc: 29, cur_sc: 4, cur_st: 6, cur_ac: 230, pop_2011: 72626809, sc_2011: 11342320, st_2011: 15316784, pop_proj: 87000000, tile: [3, 4] },
  { code: 'CG', name: 'Chhattisgarh', type: 'State', region: 'Central', bloc: 'North', cur_pc: 11, cur_sc: 1, cur_st: 4, cur_ac: 90, pop_2011: 25545198, sc_2011: 3274269, st_2011: 7822902, pop_proj: 30000000, tile: [4, 4] },
  { code: 'DD', name: 'Dadra & Nagar Haveli and Daman & Diu', type: 'UT', region: 'West', cur_pc: 2, cur_sc: 0, cur_st: 1, cur_ac: 0, pop_2011: 586956, sc_2011: 12310, st_2011: 193927, pop_proj: 950000, tile: [1, 5] },
  { code: 'MH', name: 'Maharashtra', type: 'State', region: 'West', cur_pc: 48, cur_sc: 5, cur_st: 4, cur_ac: 288, pop_2011: 112374333, sc_2011: 13275898, st_2011: 10510213, pop_proj: 128000000, tile: [2, 5] },
  { code: 'TG', name: 'Telangana', type: 'State', region: 'South', bloc: 'South', cur_pc: 17, cur_sc: 3, cur_st: 2, cur_ac: 119, pop_2011: 35003674, sc_2011: 5408800, st_2011: 3177940, pop_proj: 38500000, tile: [3, 5] },
  { code: 'GA', name: 'Goa', type: 'State', region: 'West', cur_pc: 2, cur_sc: 0, cur_st: 0, cur_ac: 40, pop_2011: 1458545, sc_2011: 25449, st_2011: 149275, pop_proj: 1600000, tile: [2, 6] },
  { code: 'KA', name: 'Karnataka', type: 'State', region: 'South', bloc: 'South', cur_pc: 28, cur_sc: 5, cur_st: 2, cur_ac: 224, pop_2011: 61095297, sc_2011: 10474992, st_2011: 4248987, pop_proj: 68000000, tile: [3, 6] },
  { code: 'AP', name: 'Andhra Pradesh', type: 'State', region: 'South', bloc: 'South', cur_pc: 25, cur_sc: 4, cur_st: 1, cur_ac: 175, pop_2011: 49577103, sc_2011: 8445398, st_2011: 2739919, pop_proj: 53000000, tile: [4, 6] },
  { code: 'KL', name: 'Kerala', type: 'State', region: 'South', bloc: 'South', cur_pc: 20, cur_sc: 2, cur_st: 0, cur_ac: 140, pop_2011: 33406061, sc_2011: 3039573, st_2011: 484839, pop_proj: 36000000, tile: [3, 7] },
  { code: 'TN', name: 'Tamil Nadu', type: 'State', region: 'South', bloc: 'South', cur_pc: 39, cur_sc: 7, cur_st: 0, cur_ac: 234, pop_2011: 72147030, sc_2011: 14438445, st_2011: 794697, pop_proj: 77000000, tile: [4, 7] },
  { code: 'PY', name: 'Puducherry', type: 'UT', region: 'South', bloc: 'South', cur_pc: 1, cur_sc: 0, cur_st: 0, cur_ac: 30, pop_2011: 1247953, sc_2011: 196325, st_2011: 0, pop_proj: 1650000, tile: [5, 7] },
  { code: 'LD', name: 'Lakshadweep', type: 'UT', region: 'South', cur_pc: 1, cur_sc: 0, cur_st: 1, cur_ac: 0, pop_2011: 64473, sc_2011: 0, st_2011: 61120, pop_proj: 70000, tile: [1, 7] },
  { code: 'AN', name: 'Andaman & Nicobar Islands', type: 'UT', region: 'East', cur_pc: 1, cur_sc: 0, cur_st: 0, cur_ac: 0, pop_2011: 380581, sc_2011: 0, st_2011: 28530, pop_proj: 400000, tile: [7, 7] },
];

export const STATE_BY_CODE: Record<string, StateRow> = Object.fromEntries(STATES.map((s) => [s.code, s]));

/** Best-effort match of a state name / code from an uploaded file (DataMeet uses ST_NAME etc.). */
export function matchState(nameOrCode: string | undefined): StateRow | undefined {
  if (!nameOrCode) return undefined;
  const k = String(nameOrCode).trim().toLowerCase().replace(/[^a-z]/g, '');
  return STATES.find(
    (s) => s.code.toLowerCase() === k || s.name.toLowerCase().replace(/[^a-z]/g, '') === k ||
      (k.length > 5 && s.name.toLowerCase().replace(/[^a-z]/g, '').startsWith(k.slice(0, 6))),
  );
}

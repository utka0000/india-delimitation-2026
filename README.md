# India Delimitation 2026: Current vs. Projected Constituency Boundary Explorer

React + TypeScript + Tailwind + Leaflet dashboard that projects Lok Sabha seats for every
State/UT under a user-chosen House size and allocation rule (including the 2026 package's
uniform +50%, 543 → 824), with SC/ST and 33% Women's reservation, on the real 543 constituency map.

> **Data status.** Constituency and state boundaries are real (DataMeet). Census 2011 totals are transcribed and the 2026 population figures are illustrative placeholders; verify before citing.

## Quick start

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # production build -> dist/
npm run build:single   # one self-contained HTML file -> dist-single/index.html
```

Optional basemap for self-hosted builds: `VITE_BASEMAP_URL="https://tile.openstreetmap.org/{z}/{x}/{y}.png" npm run dev`
(respect the tile provider's usage policy). The hosted preview has no basemap because its sandbox blocks remote tiles.

## What the dashboard shows

One page, all 36 States/UTs:

* **Scenario bar.** Pick the projected Lok Sabha size (slider, number box, or presets 543 / 650 / 753 / 824 / 888 / 1,000) and how seats are shared:
  *Frozen shares* (rounding-up divisor method, ceil(current × m); at 824 it equals the package's ceil(1.5 × current) rule),
  *By 2011 Census population* or *By 2026 population estimate* (Huntington-Hill), with an optional "no state gets fewer seats than today" floor.
* **KPI strip.** Total seats, average population per MP, inter-state inequality (largest ÷ smallest population per MP among states with 5+ seats), SC, ST and Women's seats.
* **Maps.** Side by side (today vs projected, one shared colour scale for seats, population per MP or SC+ST share, synced pan/zoom) or a single map. Selecting a state anywhere zooms both maps to it; "Show all India" zooms out. The real 543 current constituencies (DataMeet, 2008 delimitation) with state borders, coloured by seat growth %, seats added, projected population per MP, population-based minus frozen seats, or current reservation category. Hover for figures, click to select a state.
* **State panel, sortable table of every State/UT, North vs South comparison, per-state gain/loss chart.**
* **Exports.** State table (.csv) and the 543 constituencies with the scenario's state figures attached (.geojson).

**Projected boundaries (illustrative).** The right-hand map groups real Assembly Constituencies (DataMeet `ac.geojson`, CC BY 2.5 India) into each state's scenario seat count with `src/engine/redistrict.ts` (seed-and-grow, repair, local search): whole ACs only, contiguous, floor..ceil(ACs ÷ seats) ACs per seat, ±10% population target, compactness and district-integrity terms. See `src/engine/projected.ts`. Assumptions: equal population per AC within a state; SC/ST concentration inferred from today's reserved PCs. Plug real AC-level Census PCA (e.g. SHRUG) into `unitsFor()` for real analysis. UTs without ACs keep their current outline.

## Rebuilding the map data

`src/data/india.topo.json` is generated from DataMeet's maps repo (MIT licence):

```bash
curl -LO https://raw.githubusercontent.com/datameet/maps/master/parliamentary-constituencies/india_pc_2019_simplified.geojson
curl -LO https://raw.githubusercontent.com/datameet/maps/master/website/docs/data/geojson/states.geojson
node scripts/prep-pcs.mjs india_pc_2019_simplified.geojson states.geojson
curl -LO https://raw.githubusercontent.com/datameet/maps/master/website/docs/data/geojson/ac.geojson
node scripts/prep-acs.mjs ac.geojson india_pc_2019_simplified.geojson   # -> src/data/acs.topo.json
```

Seat numbers, Census 2011 populations and the 2026 estimates live in `src/data/states.ts`.

## Known limitations

* Census 2011 values are transcribed; AP/Telangana and J&K/Ladakh splits are approximate. `pop_proj` (2026–27) values are illustrative placeholders.
* The literal SC/ST formula ignores special provisions (Nagaland, Arunachal, Assam autonomous districts, Sikkim's Sangha seat), so NE figures differ from any real order.
* Women's seats: state-by-state rounding gives 274, the national `round(824/3)` gives 275.

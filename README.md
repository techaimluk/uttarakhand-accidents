# Uttarakhand fatal road accident tracker

Static site (GitHub Pages). No external map or CDN dependencies.

- `data/incidents.json` incidents, each with source links. Unknown values stay null and show as "not reported".
- `data/facilities.json` hospitals (level major or primary) and helipads. Positions are approximate until verified.
- `data/state_totals.json` statewide official deaths per year, used for the coverage chart.
- `tools/collect.py` collects candidate accident posts from local news sites (WordPress API). Review candidates, then add entries to `incidents.json`.

Boundaries follow the Government of India depiction. Replace `data/uttarakhand-districts.geojson` with the Survey of India file before official use.

- `tools/roaddist.py` fills `road_km` / `road_min` (and `_primary` variants) using the public OSRM router. Run after adding incidents. Distances are estimates from the nearest road to an approximate crash point.

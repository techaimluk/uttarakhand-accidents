# Uttarakhand fatal road accident tracker

Static site (GitHub Pages). No external map or CDN dependencies.

- `data/incidents.json` incidents, each with source links. Unknown values stay null and show as "not reported".
- `data/facilities.json` hospitals (level major or primary) and helipads. Positions are approximate until verified.
- `data/state_totals.json` official figures from the Uttarakhand Transport Department: deaths, accidents and injured per year (2016-2024), provisional 2025, district-wise deaths 2017-2024 transcribed from the state Road Safety Year Books (each year checked to add up to the state total), and black spot counts by district. Used by the coverage chart and the Official figures tab. When a new Year Book is published, add its district table here.
- `tools/collect.py` collects candidate accident posts from local news outlets: WordPress sites through their API (`SITES`) and RSS feeds (`FEEDS`), including Amar Ujala's 17 Uttarakhand feeds, Uttarakhand Post's news sitemaps (`SITEMAPS`), and Google News searches for outlets that cannot be read directly (Dainik Jagran, Hindustan, Dainik Bhaskar, ETV Bharat). Google News results are kept only if the title names an Uttarakhand place (`PLACE`). It prints a status line for each source, so a failed source is not mistaken for one with no news. To add an outlet, add it to `SITES` or `FEEDS`. Review candidates, then add entries to `incidents.json`.

Boundaries follow the Government of India depiction. Replace `data/uttarakhand-districts.geojson` with the Survey of India file before official use.

- `tools/roaddist.py` fills `road_km` / `road_min` (and `_primary` variants) using the public OSRM router. Run after adding incidents. Distances are estimates from the nearest road to an approximate crash point.

## Instructions for the daily update run
- Include road crashes with at least one death, and also non-fatal crashes with 5 or more people injured (they feed the "Major accidents" tab; `fatalities` may be 0).
- After adding incidents, run `python3 -I tools/roaddist.py` to fill road distances (needs router.project-osrm.org; skip and report if unreachable).
- Confirm in the article that the crash happened in Uttarakhand: border-district feeds also carry crashes in Nepal and Uttar Pradesh.
- Never invent values: use null for anything the article does not state.

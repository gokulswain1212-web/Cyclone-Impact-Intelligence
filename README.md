# Cyclone Impact Intelligence (CycloneIQ)

Historical cyclone impact intelligence for India: seasonal red zones, impact severity, verified damage, and month-ahead state alert scores.

This is **not** an official IMD warning product.

## Dashboard pages

1. **Overview** — sample totals, top-risk states, and a regional risk snapshot.
2. **Cyclone risk map** — state polygons shaded by historical risk, alert details, and best-track points extracted from the bundled workbook.
3. **Damage analysis** — filter available event and state damage records by state, year, and cyclone; scenario severity estimates are shown separately from reported damage.
4. **Cyclone frequency & trends** — annual event counts by India or selected state, plus month/season risk summaries.
5. **Death & human impact** — reported event- and state-level deaths, missing/injured people, and affected/exposed populations with the same filters.
6. **Disaster preparedness & help** — general preparedness steps and links to official IMD and NDMA sources.

The starter data is a researched sample, not a complete census. Blank values mean
not verified, not zero. Seasonal scores and scenario predictions are planning
support only, not official forecasts or warnings. The impact model does not
use rainfall, storm surge, flooding, or live forecast conditions because the
historical training data has no verified labels for these inputs.

## Map data and attribution

The state boundaries in `frontend/public/geo/india-states.geojson` are
geoBoundaries India ADM1 (2011), sourced from the DataMeet India community and
identified by the source metadata as CC BY 2.5 India. See
[geoBoundaries](https://www.geoboundaries.org/) and
[DataMeet States](https://projects.datameet.org/maps/states/).
Attribution is also shown on the map.

Tracks in `frontend/public/geo/cyclone-tracks.json` are exported from the
bundled `data/raw/78b4b0_Best_Tracks__Data__1982-2026_.xlsx` workbook for
matching events. Rebuild them with `python scripts/build_cyclone_tracks.py`.
Verify track provenance against the official cyclone report before operational
use.

## Run locally

**Backend**

```bash
cd backend
pip install -r requirements.txt
python ../scripts/build_seasonal_risk.py
python ../scripts/train_impact_severity.py
uvicorn app.main:app --reload --port 8000
```

**Frontend**

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The UI calls `http://127.0.0.1:8000`.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/overview` | Dashboard totals |
| GET | `/api/v1/seasonal-risk` | Month × state risk |
| GET | `/api/v1/impact-severity` | Model report |
| POST | `/api/v1/impact-severity/predict` | Scenario estimate |
| GET | `/api/v1/analytics` | Verified human/damage tables |
| GET | `/api/v1/alerts` | Upcoming state alerts |

## Data

Starter pack in `data/raw/`. Blanks mean **not verified**, not zero. The 1999 Odisha Super Cyclone is treated as an outlier in the severity model.

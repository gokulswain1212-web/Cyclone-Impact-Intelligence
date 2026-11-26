"""
Seasonal cyclone risk for Indian states.

Builds month × state historical exposure from event history and state damage
rows. Risk is evidence-based frequency + intensity weighting — not an official
forecast.
"""

from __future__ import annotations

from collections import defaultdict
from pathlib import Path
from typing import Any

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[3]
RAW_DIR = PROJECT_ROOT / "data" / "raw"
PROCESSED_DIR = PROJECT_ROOT / "data" / "processed"

EVENT_FILE = RAW_DIR / "cyclone_event_history.csv"
STATE_FILE = RAW_DIR / "cyclone_state_damage.csv"

MONTH_NAMES = {
    1: "January",
    2: "February",
    3: "March",
    4: "April",
    5: "May",
    6: "June",
    7: "July",
    8: "August",
    9: "September",
    10: "October",
    11: "November",
    12: "December",
}

SEASON_BY_MONTH = {
    1: "Winter",
    2: "Winter",
    3: "Winter",
    4: "Pre-monsoon",
    5: "Pre-monsoon",
    6: "Pre-monsoon",
    7: "Monsoon",
    8: "Monsoon",
    9: "Monsoon",
    10: "Post-monsoon",
    11: "Post-monsoon",
    12: "Post-monsoon",
}

INTENSITY_WEIGHT = {
    "Super Cyclonic Storm": 5.0,
    "Extremely Severe Cyclonic Storm": 4.0,
    "Very Severe Cyclonic Storm": 3.0,
    "Severe Cyclonic Storm": 2.0,
    "Cyclonic Storm": 1.0,
}

# Explicit state tokens found in region text (order: longer phrases first).
STATE_PATTERNS: list[tuple[str, str]] = [
    ("dadra and nagar haveli and daman and diu", "Dadra and Nagar Haveli and Daman and Diu"),
    ("dadra and nagar haveli", "Dadra and Nagar Haveli and Daman and Diu"),
    ("daman and diu", "Dadra and Nagar Haveli and Daman and Diu"),
    ("andhra pradesh", "Andhra Pradesh"),
    ("west bengal", "West Bengal"),
    ("tamil nadu", "Tamil Nadu"),
    ("lakshadweep", "Lakshadweep"),
    ("maharashtra", "Maharashtra"),
    ("puducherry", "Puducherry"),
    ("jharkhand", "Jharkhand"),
    ("karnataka", "Karnataka"),
    ("gujarat", "Gujarat"),
    ("odisha", "Odisha"),
    ("kerala", "Kerala"),
    ("goa", "Goa"),
]

REGION_EXPANSIONS: dict[str, list[str]] = {
    "western india": ["Gujarat", "Maharashtra"],
    "east coast india": ["Andhra Pradesh", "Odisha", "Tamil Nadu", "West Bengal"],
    "northeast india": ["West Bengal", "Assam"],
}


def _parse_states(text: str | float | None) -> list[str]:
    if text is None or (isinstance(text, float) and pd.isna(text)):
        return []
    raw = str(text).strip()
    if not raw:
        return []

    lower = raw.lower()
    found: list[str] = []

    for pattern, state in STATE_PATTERNS:
        if pattern in lower and state not in found:
            found.append(state)

    for phrase, states in REGION_EXPANSIONS.items():
        if phrase in lower:
            for state in states:
                if state not in found:
                    found.append(state)

    return found


def _intensity_weight(category: str | float | None) -> float:
    if category is None or (isinstance(category, float) and pd.isna(category)):
        return 1.0
    return INTENSITY_WEIGHT.get(str(category).strip(), 1.0)


def _risk_level(event_count: int, risk_score: float) -> str:
    if event_count >= 3 or risk_score >= 8:
        return "Red"
    if event_count >= 2 or risk_score >= 4:
        return "Orange"
    if event_count >= 1:
        return "Yellow"
    return "Green"


def _load_frames() -> tuple[pd.DataFrame, pd.DataFrame]:
    if not EVENT_FILE.exists():
        raise FileNotFoundError(f"Missing event history: {EVENT_FILE}")
    events = pd.read_csv(EVENT_FILE)
    states = pd.read_csv(STATE_FILE) if STATE_FILE.exists() else pd.DataFrame()
    return events, states


def _build_exposure_rows(
    events: pd.DataFrame, state_damage: pd.DataFrame
) -> list[dict[str, Any]]:
    """One row per cyclone × state exposure with optional month."""
    intensity_by_name: dict[str, str] = {}
    date_by_key: dict[tuple[str, int], Any] = {}

    for _, row in events.iterrows():
        name = str(row.get("cyclone_name", "")).strip()
        year = int(row["year"]) if pd.notna(row.get("year")) else None
        intensity_by_name[name] = (
            str(row["imd_intensity_category"])
            if pd.notna(row.get("imd_intensity_category"))
            else "Unknown"
        )
        if year is not None:
            date_by_key[(name, year)] = row.get("landfall_date")

    rows: list[dict[str, Any]] = []
    seen: set[tuple[str, int, str]] = set()

    # Event-level region parsing
    for _, row in events.iterrows():
        name = str(row.get("cyclone_name", "")).strip()
        year = int(row["year"]) if pd.notna(row.get("year")) else None
        if year is None:
            continue

        month = None
        landfall = row.get("landfall_date")
        if pd.notna(landfall):
            dt = pd.to_datetime(landfall, errors="coerce")
            if pd.notna(dt):
                month = int(dt.month)

        states = _parse_states(row.get("primary_affected_region"))
        weight = _intensity_weight(row.get("imd_intensity_category"))
        category = (
            str(row["imd_intensity_category"])
            if pd.notna(row.get("imd_intensity_category"))
            else "Unknown"
        )

        for state in states:
            key = (name, year, state)
            if key in seen:
                continue
            seen.add(key)
            rows.append(
                {
                    "cyclone_name": name,
                    "year": year,
                    "month": month,
                    "state": state,
                    "imd_intensity_category": category,
                    "intensity_weight": weight,
                    "source": "event_region",
                }
            )

    # State-damage file (higher geographic precision when available)
    if not state_damage.empty:
        for _, row in state_damage.iterrows():
            name = str(row.get("cyclone_name", "")).strip()
            year = int(row["year"]) if pd.notna(row.get("year")) else None
            state = str(row.get("state_or_ut", "")).strip()
            if year is None or not state:
                continue

            key = (name, year, state)
            month = None
            landfall = row.get("landfall_date")
            if pd.notna(landfall):
                dt = pd.to_datetime(landfall, errors="coerce")
                if pd.notna(dt):
                    month = int(dt.month)
            elif (name, year) in date_by_key and pd.notna(date_by_key[(name, year)]):
                dt = pd.to_datetime(date_by_key[(name, year)], errors="coerce")
                if pd.notna(dt):
                    month = int(dt.month)

            category = intensity_by_name.get(name, "Unknown")
            weight = _intensity_weight(category)

            if key in seen:
                # Prefer state-damage as source label if already present
                for existing in rows:
                    if (
                        existing["cyclone_name"] == name
                        and existing["year"] == year
                        and existing["state"] == state
                    ):
                        existing["source"] = "state_damage"
                        if existing["month"] is None and month is not None:
                            existing["month"] = month
                        break
                continue

            seen.add(key)
            rows.append(
                {
                    "cyclone_name": name,
                    "year": year,
                    "month": month,
                    "state": state,
                    "imd_intensity_category": category,
                    "intensity_weight": weight,
                    "source": "state_damage",
                }
            )

    return rows


def compute_seasonal_risk() -> dict[str, Any]:
    events, state_damage = _load_frames()
    exposure = _build_exposure_rows(events, state_damage)
    exposure_df = pd.DataFrame(exposure)

    if exposure_df.empty:
        return {
            "status": "empty",
            "message": "No state exposures could be derived from datasets.",
            "event_count": int(len(events)),
            "matrix": [],
            "by_season": [],
            "peak_months": [],
            "top_red_zones": [],
            "state_totals": [],
            "month_totals": [],
        }

    # Month × state aggregation (dated exposures only)
    dated = exposure_df[exposure_df["month"].notna()].copy()
    dated["month"] = dated["month"].astype(int)

    matrix_rows: list[dict[str, Any]] = []
    if not dated.empty:
        grouped = (
            dated.groupby(["month", "state"], as_index=False)
            .agg(
                event_count=("cyclone_name", "nunique"),
                risk_score=("intensity_weight", "sum"),
                cyclones=("cyclone_name", lambda s: sorted(set(s))),
            )
            .sort_values(["month", "risk_score"], ascending=[True, False])
        )

        for _, row in grouped.iterrows():
            month = int(row["month"])
            score = float(row["risk_score"])
            count = int(row["event_count"])
            matrix_rows.append(
                {
                    "month": month,
                    "month_name": MONTH_NAMES[month],
                    "season": SEASON_BY_MONTH[month],
                    "state": row["state"],
                    "event_count": count,
                    "risk_score": round(score, 2),
                    "risk_level": _risk_level(count, score),
                    "cyclones": row["cyclones"],
                }
            )

    # Season × state rollup
    season_map: dict[tuple[str, str], dict[str, Any]] = defaultdict(
        lambda: {"event_count": 0, "risk_score": 0.0, "months": set(), "cyclones": set()}
    )
    for item in matrix_rows:
        key = (item["season"], item["state"])
        bucket = season_map[key]
        bucket["event_count"] += item["event_count"]
        bucket["risk_score"] += item["risk_score"]
        bucket["months"].add(item["month_name"])
        bucket["cyclones"].update(item["cyclones"])

    by_season: list[dict[str, Any]] = []
    for (season, state), bucket in season_map.items():
        count = int(bucket["event_count"])
        score = float(bucket["risk_score"])
        by_season.append(
            {
                "season": season,
                "state": state,
                "event_count": count,
                "risk_score": round(score, 2),
                "risk_level": _risk_level(count, score),
                "active_months": sorted(bucket["months"]),
                "cyclones": sorted(bucket["cyclones"]),
            }
        )
    by_season.sort(key=lambda x: (-x["risk_score"], x["season"], x["state"]))

    # Peak months (all India)
    month_totals: list[dict[str, Any]] = []
    if not dated.empty:
        mt = (
            dated.groupby("month", as_index=False)
            .agg(
                event_count=("cyclone_name", "nunique"),
                risk_score=("intensity_weight", "sum"),
                states=("state", lambda s: sorted(set(s))),
            )
            .sort_values("risk_score", ascending=False)
        )
        for _, row in mt.iterrows():
            month = int(row["month"])
            month_totals.append(
                {
                    "month": month,
                    "month_name": MONTH_NAMES[month],
                    "season": SEASON_BY_MONTH[month],
                    "event_count": int(row["event_count"]),
                    "risk_score": round(float(row["risk_score"]), 2),
                    "states": row["states"],
                }
            )

    # State totals (include undated exposures)
    state_totals: list[dict[str, Any]] = []
    st = (
        exposure_df.groupby("state", as_index=False)
        .agg(
            event_count=("cyclone_name", "nunique"),
            risk_score=("intensity_weight", "sum"),
            cyclones=("cyclone_name", lambda s: sorted(set(s))),
        )
        .sort_values("risk_score", ascending=False)
    )
    for _, row in st.iterrows():
        count = int(row["event_count"])
        score = float(row["risk_score"])
        state_totals.append(
            {
                "state": row["state"],
                "event_count": count,
                "risk_score": round(score, 2),
                "risk_level": _risk_level(count, score),
                "cyclones": row["cyclones"],
            }
        )

    red_zones = [row for row in by_season if row["risk_level"] == "Red"]
    orange_zones = [row for row in by_season if row["risk_level"] == "Orange"]

    dated_events = int(events["landfall_date"].notna().sum()) if "landfall_date" in events.columns else 0

    return {
        "status": "ok",
        "method": "historical_frequency_intensity_weighted",
        "disclaimer": (
            "Seasonal risk is derived from this project's verified historical "
            "sample only. It is not an official IMD warning product."
        ),
        "event_count": int(len(events)),
        "events_with_landfall_date": dated_events,
        "exposure_rows": int(len(exposure_df)),
        "dated_exposure_rows": int(len(dated)),
        "matrix": matrix_rows,
        "by_season": by_season,
        "peak_months": month_totals[:5],
        "month_totals": month_totals,
        "state_totals": state_totals,
        "top_red_zones": red_zones[:10],
        "orange_zones": orange_zones[:10],
        "season_order": ["Winter", "Pre-monsoon", "Monsoon", "Post-monsoon"],
    }


def export_seasonal_risk() -> dict[str, Any]:
    """Compute and write processed artifacts for reuse."""
    result = compute_seasonal_risk()
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    matrix_path = PROCESSED_DIR / "seasonal_risk_month_state.csv"
    season_path = PROCESSED_DIR / "seasonal_risk_by_season.csv"
    summary_path = PROCESSED_DIR / "seasonal_risk_summary.json"

    if result["matrix"]:
        pd.DataFrame(result["matrix"]).assign(
            cyclones=lambda d: d["cyclones"].apply(lambda x: "|".join(x))
        ).to_csv(matrix_path, index=False)
    else:
        pd.DataFrame(
            columns=[
                "month",
                "month_name",
                "season",
                "state",
                "event_count",
                "risk_score",
                "risk_level",
                "cyclones",
            ]
        ).to_csv(matrix_path, index=False)

    if result["by_season"]:
        pd.DataFrame(result["by_season"]).assign(
            active_months=lambda d: d["active_months"].apply(lambda x: "|".join(x)),
            cyclones=lambda d: d["cyclones"].apply(lambda x: "|".join(x)),
        ).to_csv(season_path, index=False)

    import json

    with summary_path.open("w", encoding="utf-8") as fh:
        json.dump(result, fh, indent=2)

    result["artifacts"] = {
        "matrix_csv": str(matrix_path),
        "season_csv": str(season_path),
        "summary_json": str(summary_path),
    }
    return result

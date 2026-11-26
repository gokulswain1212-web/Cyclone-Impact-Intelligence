"""Historical human-impact and damage analytics from verified CSVs."""

from __future__ import annotations

from typing import Any

import pandas as pd

from app.services.seasonal_risk import EVENT_FILE, STATE_FILE, _parse_states


def _safe_sum(series: pd.Series) -> float | None:
    values = pd.to_numeric(series, errors="coerce").dropna()
    if values.empty:
        return None
    return float(values.sum())


def compute_analytics() -> dict[str, Any]:
    events = pd.read_csv(EVENT_FILE)
    states = pd.read_csv(STATE_FILE) if STATE_FILE.exists() else pd.DataFrame()

    events = events.copy()
    events["primary_state"] = events["primary_affected_region"].apply(
        lambda x: (_parse_states(x)[0] if _parse_states(x) else None)
    )

    event_rows = []
    for _, row in events.iterrows():
        event_rows.append(
            {
                "cyclone_id": row.get("cyclone_id"),
                "cyclone_name": row.get("cyclone_name"),
                "year": int(row["year"]) if pd.notna(row.get("year")) else None,
                "landfall_date": row.get("landfall_date") if pd.notna(row.get("landfall_date")) else None,
                "state": row.get("primary_state"),
                "affected_states": _parse_states(row.get("primary_affected_region")),
                "imd_intensity_category": row.get("imd_intensity_category"),
                "max_wind_speed_kmh": (
                    float(row["max_wind_speed_kmh"])
                    if pd.notna(row.get("max_wind_speed_kmh"))
                    else None
                ),
                "deaths_reported": (
                    float(row["deaths_reported"]) if pd.notna(row.get("deaths_reported")) else None
                ),
                "people_affected_million": (
                    float(row["people_affected_million"])
                    if pd.notna(row.get("people_affected_million"))
                    else None
                ),
                "people_exposed_million": (
                    float(row["people_exposed_million"])
                    if pd.notna(row.get("people_exposed_million"))
                    else None
                ),
                "economic_damage_usd_million": (
                    float(row["economic_damage_usd_million"])
                    if pd.notna(row.get("economic_damage_usd_million"))
                    else None
                ),
                "source_url": row.get("source_url") if pd.notna(row.get("source_url")) else None,
                "data_quality_notes": (
                    row.get("data_quality_notes")
                    if pd.notna(row.get("data_quality_notes"))
                    else None
                ),
                "deaths_per_million_affected": (
                    float(row["deaths_per_million_affected"])
                    if pd.notna(row.get("deaths_per_million_affected"))
                    else None
                ),
            }
        )

    state_rows = []
    if not states.empty:
        for _, row in states.iterrows():
            state_rows.append(
                {
                    "cyclone_name": row.get("cyclone_name"),
                    "year": int(row["year"]) if pd.notna(row.get("year")) else None,
                    "state_or_ut": row.get("state_or_ut"),
                    "source_url": row.get("source_url") if pd.notna(row.get("source_url")) else None,
                    "source_notes": (
                        row.get("source_notes") if pd.notna(row.get("source_notes")) else None
                    ),
                    "data_status": (
                        row.get("data_status") if pd.notna(row.get("data_status")) else None
                    ),
                    "deaths": float(row["deaths"]) if pd.notna(row.get("deaths")) else None,
                    "missing_persons": (
                        float(row["missing_persons"])
                        if pd.notna(row.get("missing_persons"))
                        else None
                    ),
                    "injured_persons": (
                        float(row["injured_persons"])
                        if pd.notna(row.get("injured_persons"))
                        else None
                    ),
                    "people_affected": (
                        float(row["people_affected"]) if pd.notna(row.get("people_affected")) else None
                    ),
                    "houses_damaged_total": (
                        float(row["houses_damaged_total"])
                        if pd.notna(row.get("houses_damaged_total"))
                        else None
                    ),
                    "crop_area_affected_ha": (
                        float(row["crop_area_affected_ha"])
                        if pd.notna(row.get("crop_area_affected_ha"))
                        else None
                    ),
                    "cattle_lost": float(row["cattle_lost"]) if pd.notna(row.get("cattle_lost")) else None,
                    "economic_loss_inr_crore": (
                        float(row["economic_loss_inr_crore"])
                        if pd.notna(row.get("economic_loss_inr_crore"))
                        else None
                    ),
                    "deaths_per_100k_affected": (
                        float(row["deaths_per_100k_affected"])
                        if pd.notna(row.get("deaths_per_100k_affected"))
                        else None
                    ),
                    "data_status": row.get("data_status"),
                }
            )

    deaths_known = [r for r in event_rows if r["deaths_reported"] is not None]
    modern_deaths = [r for r in deaths_known if (r["deaths_reported"] or 0) < 1000]

    return {
        "status": "ok",
        "event_count": len(event_rows),
        "events_with_deaths": len(deaths_known),
        "total_deaths_reported": _safe_sum(events["deaths_reported"]),
        "total_deaths_excluding_1999": _safe_sum(
            events.loc[events["deaths_reported"].fillna(0) < 1000, "deaths_reported"]
        ),
        "median_modern_deaths": (
            float(pd.Series([r["deaths_reported"] for r in modern_deaths]).median())
            if modern_deaths
            else None
        ),
        "verified_economic_usd_million": _safe_sum(events["economic_damage_usd_million"]),
        "verified_people_exposed_million": _safe_sum(events["people_exposed_million"]),
        "state_rows": len(state_rows),
        "houses_damaged_total": _safe_sum(states["houses_damaged_total"]) if not states.empty else None,
        "crop_area_affected_ha": _safe_sum(states["crop_area_affected_ha"]) if not states.empty else None,
        "events": event_rows,
        "state_damage": state_rows,
        "note": (
            "Blank fields are unverified, not zero. 1999 Super Cyclone dominates "
            "total deaths and should be reported separately."
        ),
    }

"""Upcoming-season state alert scoring from historical seasonal risk."""

from __future__ import annotations

from datetime import date
from typing import Any

from app.services.impact_severity import predict_impact_severity
from app.services.seasonal_risk import MONTH_NAMES, SEASON_BY_MONTH, compute_seasonal_risk

COASTAL_STATES = [
    "Odisha",
    "Andhra Pradesh",
    "West Bengal",
    "Tamil Nadu",
    "Gujarat",
    "Maharashtra",
    "Kerala",
    "Karnataka",
    "Goa",
    "Puducherry",
    "Lakshadweep",
]


def _alert_level(month_score: float, season_level: str) -> str:
    if month_score >= 8 or season_level == "Red":
        return "Red Alert"
    if month_score >= 4 or season_level == "Orange":
        return "Alert"
    if month_score >= 1 or season_level == "Yellow":
        return "Watch"
    return "Monitor"


def compute_upcoming_alerts(
    month: int | None = None,
    intensity: str = "Very Severe Cyclonic Storm",
    wind_kmh: float | None = 140,
) -> dict[str, Any]:
    today = date.today()
    month = month or today.month
    season = SEASON_BY_MONTH[month]
    risk = compute_seasonal_risk()

    month_rows = [row for row in risk.get("matrix", []) if row["month"] == month]
    month_by_state = {row["state"]: row for row in month_rows}
    season_by_state = {
        row["state"]: row
        for row in risk.get("by_season", [])
        if row["season"] == season
    }

    alerts: list[dict[str, Any]] = []
    seen: set[str] = set()
    candidates = list(dict.fromkeys([*month_by_state.keys(), *season_by_state.keys(), *COASTAL_STATES]))

    for state in candidates:
        month_row = month_by_state.get(state)
        season_row = season_by_state.get(state)
        month_score = float(month_row["risk_score"]) if month_row else 0.0
        season_level = season_row["risk_level"] if season_row else "Green"
        season_score = float(season_row["risk_score"]) if season_row else 0.0
        level = _alert_level(month_score, season_level)
        if state in seen:
            continue
        seen.add(state)

        impact = None
        if level in {"Red Alert", "Alert", "Watch"}:
            try:
                impact = predict_impact_severity(
                    imd_intensity_category=intensity,
                    state=state,
                    max_wind_speed_kmh=wind_kmh,
                    month=month,
                )
            except Exception:  # noqa: BLE001
                impact = None

        alerts.append(
            {
                "state": state,
                "month": month,
                "month_name": MONTH_NAMES[month],
                "season": season,
                "alert_level": level,
                "month_event_count": int(month_row["event_count"]) if month_row else 0,
                "month_risk_score": round(month_score, 2),
                "season_risk_score": round(season_score, 2),
                "season_risk_level": season_level,
                "historical_cyclones": (month_row or {}).get("cyclones", [])
                or (season_row or {}).get("cyclones", []),
                "severity_if_vscs": impact["severity_class"] if impact else None,
                "predicted_deaths_if_landfall": impact["predicted_deaths"] if impact else None,
                "economic_class_if_landfall": impact["economic_class"] if impact else None,
            }
        )

    rank = {"Red Alert": 0, "Alert": 1, "Watch": 2, "Monitor": 3}
    alerts.sort(key=lambda x: (rank.get(x["alert_level"], 9), -x["month_risk_score"], x["state"]))

    return {
        "status": "ok",
        "as_of": today.isoformat(),
        "month": month,
        "month_name": MONTH_NAMES[month],
        "season": season,
        "scenario_intensity": intensity,
        "alerts": alerts,
        "priority_states": [row["state"] for row in alerts if row["alert_level"] == "Red Alert"],
        "disclaimer": (
            "These are historical season-readiness scores for the selected month, "
            "not live IMD cyclone warnings. Always follow official IMD/NDMA alerts."
        ),
    }

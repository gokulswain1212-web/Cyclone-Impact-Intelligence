from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.services.alerts import compute_upcoming_alerts
from app.services.analytics import compute_analytics
from app.services.impact_severity import (
    get_impact_severity_report,
    predict_impact_severity,
    train_impact_severity,
)
from app.services.seasonal_risk import compute_seasonal_risk, export_seasonal_risk

app = FastAPI(
    title="Cyclone Impact Intelligence API",
    description="Historical cyclone analysis and disaster impact intelligence for India.",
    version="1.0.0",
)


class ImpactPredictRequest(BaseModel):
    imd_intensity_category: str = Field(
        ...,
        examples=["Very Severe Cyclonic Storm"],
        description="IMD intensity category",
    )
    state: str = Field(..., examples=["Odisha"])
    max_wind_speed_kmh: float | None = Field(default=None, examples=[150])
    month: int | None = Field(default=None, ge=1, le=12, examples=[10])


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "project": "Cyclone Impact Intelligence",
        "status": "running",
        "message": "Welcome to the CII API",
        "endpoints": [
            "/api/v1/health",
            "/api/v1/overview",
            "/api/v1/seasonal-risk",
            "/api/v1/seasonal-risk/rebuild",
            "/api/v1/impact-severity",
            "/api/v1/impact-severity/predict",
            "/api/v1/impact-severity/train",
            "/api/v1/analytics",
            "/api/v1/alerts",
        ],
    }


@app.get("/api/v1/health")
def health():
    try:
        risk = compute_seasonal_risk()
        data_ready = risk.get("status") == "ok"
    except Exception as exc:  # noqa: BLE001
        return {
            "status": "degraded",
            "project": "Cyclone Impact Intelligence",
            "data_ready": False,
            "message": str(exc),
        }

    return {
        "status": "healthy",
        "project": "Cyclone Impact Intelligence",
        "data_ready": data_ready,
        "seasonal_risk_ready": data_ready,
        "message": "Backend connected to historical cyclone datasets.",
    }


@app.get("/api/v1/overview")
def overview():
    risk = compute_seasonal_risk()
    analytics = compute_analytics()
    alerts = compute_upcoming_alerts()
    top_states = risk.get("state_totals", [])[:5]
    peak_months = risk.get("peak_months", [])[:3]
    red_zones = risk.get("top_red_zones", [])

    return {
        "historical_cyclones": risk.get("event_count"),
        "high_risk_regions": len(red_zones),
        "people_affected": analytics.get("verified_people_exposed_million"),
        "total_deaths_reported": analytics.get("total_deaths_reported"),
        "median_modern_deaths": analytics.get("median_modern_deaths"),
        "verified_economic_usd_million": analytics.get("verified_economic_usd_million"),
        "current_season": alerts.get("season"),
        "current_month": alerts.get("month_name"),
        "priority_alert_states": alerts.get("priority_states"),
        "data_status": "models_online",
        "peak_months": peak_months,
        "top_risk_states": top_states,
        "note": risk.get("disclaimer"),
    }


@app.get("/api/v1/seasonal-risk")
def seasonal_risk(
    season: str | None = Query(
        default=None,
        description="Optional filter: Winter, Pre-monsoon, Monsoon, Post-monsoon",
    ),
    state: str | None = Query(default=None, description="Optional Indian state/UT filter"),
):
    try:
        result = compute_seasonal_risk()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    if season:
        season_norm = season.strip().lower()
        result["by_season"] = [
            row for row in result.get("by_season", []) if row["season"].lower() == season_norm
        ]
        result["matrix"] = [
            row for row in result.get("matrix", []) if row["season"].lower() == season_norm
        ]
        result["top_red_zones"] = [
            row for row in result.get("top_red_zones", []) if row["season"].lower() == season_norm
        ]
        result["month_totals"] = [
            row for row in result.get("month_totals", []) if row["season"].lower() == season_norm
        ]
        result["peak_months"] = result["month_totals"][:5]
        result["orange_zones"] = [
            row for row in result.get("orange_zones", []) if row["season"].lower() == season_norm
        ]

    if state:
        state_norm = state.strip().lower()
        result["by_season"] = [
            row for row in result.get("by_season", []) if row["state"].lower() == state_norm
        ]
        result["matrix"] = [
            row for row in result.get("matrix", []) if row["state"].lower() == state_norm
        ]
        result["state_totals"] = [
            row for row in result.get("state_totals", []) if row["state"].lower() == state_norm
        ]
        result["top_red_zones"] = [
            row for row in result.get("top_red_zones", []) if row["state"].lower() == state_norm
        ]
        result["orange_zones"] = [
            row for row in result.get("orange_zones", []) if row["state"].lower() == state_norm
        ]

    return result


@app.post("/api/v1/seasonal-risk/rebuild")
def rebuild_seasonal_risk():
    try:
        result = export_seasonal_risk()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    return {
        "status": "rebuilt",
        "event_count": result.get("event_count"),
        "matrix_rows": len(result.get("matrix", [])),
        "artifacts": result.get("artifacts"),
        "disclaimer": result.get("disclaimer"),
    }


@app.get("/api/v1/impact-severity")
def impact_severity():
    try:
        return get_impact_severity_report()
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/impact-severity/train")
def impact_severity_train():
    try:
        result = train_impact_severity()
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "status": "trained",
        "trained_rows": result.get("trained_rows"),
        "mae_deaths": result.get("mae_deaths"),
        "severity_class_accuracy": result.get("severity_class_accuracy"),
        "model_path": result.get("model_path"),
    }


@app.post("/api/v1/impact-severity/predict")
def impact_severity_predict(payload: ImpactPredictRequest):
    try:
        return predict_impact_severity(
            imd_intensity_category=payload.imd_intensity_category,
            state=payload.state,
            max_wind_speed_kmh=payload.max_wind_speed_kmh,
            month=payload.month,
        )
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/v1/analytics")
def analytics():
    try:
        return compute_analytics()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/v1/alerts")
def alerts(
    month: int | None = Query(default=None, ge=1, le=12),
    intensity: str = Query(default="Very Severe Cyclonic Storm"),
):
    try:
        return compute_upcoming_alerts(month=month, intensity=intensity)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

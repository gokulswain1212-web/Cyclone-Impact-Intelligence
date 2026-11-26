"""
Impact severity estimation for Indian cyclones.

Hybrid estimator: intensity/geography empirical priors plus a small Random
Forest trained on winsorized verified deaths. Not an official forecast.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import LeaveOneOut
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from app.services.seasonal_risk import (
    MONTH_NAMES,
    SEASON_BY_MONTH,
    _intensity_weight,
    _parse_states,
)

PROJECT_ROOT = Path(__file__).resolve().parents[3]
RAW_DIR = PROJECT_ROOT / "data" / "raw"
PROCESSED_DIR = PROJECT_ROOT / "data" / "processed"
MODEL_DIR = PROJECT_ROOT / "models"

EVENT_FILE = RAW_DIR / "cyclone_event_history.csv"
STATE_FILE = RAW_DIR / "cyclone_state_damage.csv"
MODEL_PATH = MODEL_DIR / "impact_severity_rf.joblib"
METRICS_PATH = PROCESSED_DIR / "impact_severity_metrics.json"
PREDICTIONS_PATH = PROCESSED_DIR / "impact_severity_historical.csv"

OUTLIER_CAP = 200.0  # winsorize 1999 Super Cyclone for modern-era learning
MODEL_METHOD = "hybrid_empirical_rf_intensity_floor_loo"

COASTAL_PRIORITY = {
    "Odisha": 1.0,
    "Andhra Pradesh": 0.95,
    "West Bengal": 0.9,
    "Tamil Nadu": 0.85,
    "Gujarat": 0.8,
    "Kerala": 0.7,
    "Maharashtra": 0.65,
    "Puducherry": 0.6,
    "Karnataka": 0.55,
    "Goa": 0.5,
    "Lakshadweep": 0.45,
    "Assam": 0.35,
    "Jharkhand": 0.3,
    "Dadra and Nagar Haveli and Daman and Diu": 0.4,
}

INTENSITY_DEATH_DEFAULT = {
    "Cyclonic Storm": 8.0,
    "Severe Cyclonic Storm": 12.0,
    "Very Severe Cyclonic Storm": 35.0,
    "Extremely Severe Cyclonic Storm": 55.0,
    "Super Cyclonic Storm": 90.0,
}

ECONOMIC_CLASS = {
    "Cyclonic Storm": "Limited",
    "Severe Cyclonic Storm": "Moderate",
    "Very Severe Cyclonic Storm": "High",
    "Extremely Severe Cyclonic Storm": "Severe",
    "Super Cyclonic Storm": "Catastrophic",
}

INTENSITY_CLASS = {
    "Cyclonic Storm": "Low",
    "Severe Cyclonic Storm": "Low",
    "Very Severe Cyclonic Storm": "Moderate",
    "Extremely Severe Cyclonic Storm": "High",
    "Super Cyclonic Storm": "Extreme",
}

FEATURE_COLS = [
    "intensity_weight",
    "max_wind_speed_kmh",
    "coastal_priority",
    "state_death_prior",
    "intensity_death_prior",
    "season",
    "imd_intensity_category",
    "state",
]


def _severity_class(deaths: float) -> str:
    if deaths >= 80:
        return "Extreme"
    if deaths >= 40:
        return "High"
    if deaths >= 12:
        return "Moderate"
    return "Low"


def _severity_rank(label: str) -> int:
    return {"Low": 0, "Moderate": 1, "High": 2, "Extreme": 3}.get(label, 0)


def _final_severity(deaths: float, intensity: str) -> str:
    """Potential consequence: death estimate, floored by storm intensity."""
    from_deaths = _severity_class(deaths)
    from_intensity = INTENSITY_CLASS.get(intensity, "Moderate")
    if _severity_rank(from_intensity) > _severity_rank(from_deaths):
        return from_intensity
    return from_deaths


def _state_death_priors(state_damage: pd.DataFrame) -> dict[str, float]:
    if state_damage.empty or "deaths" not in state_damage.columns:
        return {}
    tmp = state_damage.dropna(subset=["deaths"]).copy()
    tmp = tmp[tmp["deaths"] <= OUTLIER_CAP]
    if tmp.empty:
        return {}
    grouped = tmp.groupby("state_or_ut")["deaths"].median()
    return {str(k): float(v) for k, v in grouped.items()}


def _primary_state(region: Any) -> str | None:
    states = _parse_states(region)
    return states[0] if states else None


def _empirical_deaths(
    intensity: str,
    wind: float,
    coastal: float,
    state_prior: float,
    intensity_prior: float,
) -> float:
    base = intensity_prior if intensity_prior else INTENSITY_DEATH_DEFAULT.get(intensity, 25.0)
    if not np.isnan(wind):
        base *= float(np.clip(wind / 140.0, 0.7, 1.35))
    base *= 0.65 + 0.45 * coastal
    blended = 0.7 * base + 0.3 * max(state_prior, 5.0)
    return float(np.clip(blended, 2.0, OUTLIER_CAP))


def _people_estimate(intensity_weight: float, coastal: float) -> float:
    """Order-of-magnitude people affected (millions), not a census forecast."""
    return round(max(0.15, intensity_weight * 0.35 * (0.6 + coastal)), 2)


def _json_safe_records(frame: pd.DataFrame) -> list[dict[str, Any]]:
    records = frame.to_dict(orient="records")
    for record in records:
        for key, value in record.items():
            if pd.isna(value):
                record[key] = None
            elif isinstance(value, np.generic):
                record[key] = value.item()
    return records


def _build_feature_frame(events: pd.DataFrame, state_damage: pd.DataFrame) -> pd.DataFrame:
    state_death_prior = _state_death_priors(state_damage)

    intensity_prior: dict[str, float] = dict(INTENSITY_DEATH_DEFAULT)
    labeled_events = events.dropna(subset=["deaths_reported"]).copy()
    labeled_events = labeled_events[labeled_events["deaths_reported"] <= OUTLIER_CAP]
    if not labeled_events.empty:
        grouped = labeled_events.groupby("imd_intensity_category")["deaths_reported"].median()
        for key, value in grouped.items():
            intensity_prior[str(key)] = float(value)

    rows: list[dict[str, Any]] = []
    for _, row in events.iterrows():
        month = None
        season = "Unknown"
        if pd.notna(row.get("landfall_date")):
            dt = pd.to_datetime(row["landfall_date"], errors="coerce")
            if pd.notna(dt):
                month = int(dt.month)
                season = SEASON_BY_MONTH[month]

        state = _primary_state(row.get("primary_affected_region"))
        intensity = (
            str(row["imd_intensity_category"])
            if pd.notna(row.get("imd_intensity_category"))
            else "Unknown"
        )
        wind = (
            float(row["max_wind_speed_kmh"])
            if pd.notna(row.get("max_wind_speed_kmh"))
            else np.nan
        )
        deaths = (
            float(row["deaths_reported"])
            if pd.notna(row.get("deaths_reported"))
            else np.nan
        )
        coastal = COASTAL_PRIORITY.get(state or "", 0.25)
        intensity_death_prior = intensity_prior.get(
            intensity, INTENSITY_DEATH_DEFAULT.get(intensity, 25.0)
        )
        state_prior = state_death_prior.get(state or "", 18.0)

        rows.append(
            {
                "cyclone_id": row.get("cyclone_id"),
                "cyclone_name": row.get("cyclone_name"),
                "year": int(row["year"]) if pd.notna(row.get("year")) else None,
                "month": month,
                "month_name": MONTH_NAMES.get(month, None),
                "season": season,
                "state": state or "Unknown",
                "imd_intensity_category": intensity,
                "intensity_weight": _intensity_weight(intensity),
                "max_wind_speed_kmh": wind,
                "coastal_priority": coastal,
                "state_death_prior": state_prior,
                "intensity_death_prior": intensity_death_prior,
                "empirical_deaths": _empirical_deaths(
                    intensity, wind, coastal, state_prior, intensity_death_prior
                ),
                "deaths_reported": deaths,
                "people_affected_million": (
                    float(row["people_affected_million"])
                    if pd.notna(row.get("people_affected_million"))
                    else np.nan
                ),
                "people_exposed_million": (
                    float(row["people_exposed_million"])
                    if pd.notna(row.get("people_exposed_million"))
                    else np.nan
                ),
                "economic_damage_usd_million": (
                    float(row["economic_damage_usd_million"])
                    if pd.notna(row.get("economic_damage_usd_million"))
                    else np.nan
                ),
            }
        )

    return pd.DataFrame(rows)


def _make_pipeline() -> Pipeline:
    numeric = [
        "intensity_weight",
        "max_wind_speed_kmh",
        "coastal_priority",
        "state_death_prior",
        "intensity_death_prior",
    ]
    categorical = ["season", "imd_intensity_category", "state"]

    pre = ColumnTransformer(
        transformers=[
            ("num", Pipeline(steps=[("imputer", SimpleImputer(strategy="median"))]), numeric),
            (
                "cat",
                Pipeline(
                    steps=[
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("onehot", OneHotEncoder(handle_unknown="ignore")),
                    ]
                ),
                categorical,
            ),
        ]
    )
    model = RandomForestRegressor(
        n_estimators=180,
        max_depth=3,
        min_samples_leaf=3,
        random_state=42,
    )
    return Pipeline(steps=[("prep", pre), ("model", model)])


def _combine(empirical: np.ndarray, model_pred: np.ndarray) -> np.ndarray:
    return 0.55 * empirical + 0.45 * model_pred


def train_impact_severity() -> dict[str, Any]:
    if not EVENT_FILE.exists():
        raise FileNotFoundError(f"Missing event history: {EVENT_FILE}")

    events = pd.read_csv(EVENT_FILE)
    state_damage = pd.read_csv(STATE_FILE) if STATE_FILE.exists() else pd.DataFrame()
    frame = _build_feature_frame(events, state_damage)
    labeled = frame.dropna(subset=["deaths_reported"]).copy()

    if len(labeled) < 8:
        raise ValueError("Need at least 8 events with verified deaths to train.")

    y_raw = labeled["deaths_reported"].astype(float).values
    y_cap = np.minimum(y_raw, OUTLIER_CAP)
    X = labeled[FEATURE_COLS]
    y_log = np.log1p(y_cap)

    loo = LeaveOneOut()
    model_preds = np.zeros(len(labeled))
    for train_idx, test_idx in loo.split(X):
        pipe = _make_pipeline()
        pipe.fit(X.iloc[train_idx], y_log[train_idx])
        model_preds[test_idx] = np.expm1(pipe.predict(X.iloc[test_idx]))

    empirical = labeled["empirical_deaths"].astype(float).values
    pred_deaths = _combine(empirical, model_preds)

    mae = float(mean_absolute_error(y_raw, pred_deaths))
    modern = y_raw < 1000
    mae_excl_outlier = float(mean_absolute_error(y_raw[modern], pred_deaths[modern]))
    mae_capped = float(mean_absolute_error(y_cap, pred_deaths))

    final_pipe = _make_pipeline()
    final_pipe.fit(X, y_log)

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "pipeline": final_pipe,
            "feature_cols": FEATURE_COLS,
            "sklearn_version": sklearn.__version__,
            "trained_on": int(len(labeled)),
            "intensity_death_prior": {
                str(k): float(v)
                for k, v in labeled.groupby("imd_intensity_category")["intensity_death_prior"]
                .median()
                .items()
            },
            "state_death_prior": {
                str(k): float(v)
                for k, v in labeled.groupby("state")["state_death_prior"].median().items()
            },
        },
        MODEL_PATH,
    )

    labeled = labeled.copy()
    labeled["predicted_deaths"] = np.round(pred_deaths, 1)
    labeled["actual_severity"] = labeled["deaths_reported"].apply(_severity_class)
    labeled["predicted_severity"] = [
        _final_severity(deaths, intensity)
        for deaths, intensity in zip(
            labeled["predicted_deaths"], labeled["imd_intensity_category"]
        )
    ]
    labeled["severity_match"] = labeled["actual_severity"] == labeled["predicted_severity"]
    labeled["adjacent_match"] = [
        abs(_severity_rank(a) - _severity_rank(p)) <= 1
        for a, p in zip(labeled["actual_severity"], labeled["predicted_severity"])
    ]
    labeled["economic_class"] = labeled["imd_intensity_category"].map(
        lambda x: ECONOMIC_CLASS.get(str(x), "Uncertain")
    )
    labeled["estimated_people_million"] = [
        _people_estimate(w, c)
        for w, c in zip(labeled["intensity_weight"], labeled["coastal_priority"])
    ]
    labeled.to_csv(PREDICTIONS_PATH, index=False)

    class_accuracy = float(labeled["severity_match"].mean())
    adjacent_accuracy = float(labeled["adjacent_match"].mean())

    metrics = {
        "status": "ok",
        "method": MODEL_METHOD,
        "sklearn_version": sklearn.__version__,
        "trained_rows": int(len(labeled)),
        "mae_deaths": round(mae, 2),
        "mae_deaths_excluding_super_cyclone": round(mae_excl_outlier, 2),
        "mae_deaths_capped": round(mae_capped, 2),
        "severity_class_accuracy": round(class_accuracy, 3),
        "adjacent_class_accuracy": round(adjacent_accuracy, 3),
        "disclaimer": (
            "Impact severity blends historical intensity priors with a small model. "
            "1999 Super Cyclone is treated as an outlier. Planning use only — not "
            "an official loss forecast. Rainfall, storm surge, flooding, and live "
            "weather conditions are not model inputs."
        ),
        "model_path": str(MODEL_PATH),
        "predictions_csv": str(PREDICTIONS_PATH),
    }
    with METRICS_PATH.open("w", encoding="utf-8") as fh:
        json.dump(metrics, fh, indent=2)

    keep_cols = [
        "cyclone_name",
        "year",
        "state",
        "season",
        "imd_intensity_category",
        "max_wind_speed_kmh",
        "deaths_reported",
        "predicted_deaths",
        "actual_severity",
        "predicted_severity",
        "severity_match",
        "adjacent_match",
        "economic_class",
        "estimated_people_million",
    ]
    return {**metrics, "historical": _json_safe_records(labeled[keep_cols])}


def _model_artifact_is_current() -> bool:
    if not MODEL_PATH.exists() or not METRICS_PATH.exists():
        return False
    with METRICS_PATH.open(encoding="utf-8") as fh:
        metrics = json.load(fh)
    return (
        metrics.get("method") == MODEL_METHOD
        and metrics.get("sklearn_version") == sklearn.__version__
    )


def _load_model() -> dict[str, Any]:
    if not _model_artifact_is_current():
        train_impact_severity()
    return joblib.load(MODEL_PATH)


def predict_impact_severity(
    *,
    imd_intensity_category: str,
    state: str,
    max_wind_speed_kmh: float | None = None,
    month: int | None = None,
) -> dict[str, Any]:
    artifact = _load_model()
    pipeline: Pipeline = artifact["pipeline"]
    season = SEASON_BY_MONTH.get(month, "Unknown") if month else "Unknown"

    state_damage = pd.read_csv(STATE_FILE) if STATE_FILE.exists() else pd.DataFrame()
    priors = _state_death_priors(state_damage)
    state_prior = priors.get(state, artifact.get("state_death_prior", {}).get(state, 18.0))
    intensity_prior = artifact.get("intensity_death_prior", {}).get(
        imd_intensity_category,
        INTENSITY_DEATH_DEFAULT.get(imd_intensity_category, 25.0),
    )
    coastal = COASTAL_PRIORITY.get(state, 0.25)
    wind = float(max_wind_speed_kmh) if max_wind_speed_kmh is not None else np.nan
    weight = _intensity_weight(imd_intensity_category)

    row = pd.DataFrame(
        [
            {
                "intensity_weight": weight,
                "max_wind_speed_kmh": wind,
                "coastal_priority": coastal,
                "state_death_prior": state_prior,
                "intensity_death_prior": intensity_prior,
                "season": season,
                "imd_intensity_category": imd_intensity_category,
                "state": state,
            }
        ]
    )

    model_deaths = float(np.expm1(pipeline.predict(row)[0]))
    empirical = _empirical_deaths(
        imd_intensity_category, wind, coastal, float(state_prior), float(intensity_prior)
    )
    deaths = float(np.clip(_combine(np.array([empirical]), np.array([model_deaths]))[0], 2.0, OUTLIER_CAP))
    severity = _final_severity(deaths, imd_intensity_category)
    people = _people_estimate(weight, coastal)
    economic = ECONOMIC_CLASS.get(imd_intensity_category, "Uncertain")

    return {
        "input": {
            "imd_intensity_category": imd_intensity_category,
            "state": state,
            "max_wind_speed_kmh": max_wind_speed_kmh,
            "month": month,
            "month_name": MONTH_NAMES.get(month) if month else None,
            "season": season,
        },
        "predicted_deaths": round(deaths, 1),
        "severity_class": severity,
        "economic_class": economic,
        "estimated_people_million": people,
        "interpretation": (
            f"{severity} human impact and {economic.lower()} economic damage expected "
            f"for a {imd_intensity_category} affecting {state}."
        ),
        "disclaimer": (
            "Estimate only — verify against IMD advisories and official damage assessments. "
            "Rainfall, storm surge, flooding, and live weather conditions are not model inputs."
        ),
    }


def get_impact_severity_report() -> dict[str, Any]:
    if not PREDICTIONS_PATH.exists() or not _model_artifact_is_current():
        return train_impact_severity()

    with METRICS_PATH.open(encoding="utf-8") as fh:
        metrics = json.load(fh)
    hist = pd.read_csv(PREDICTIONS_PATH)
    return {**metrics, "historical": _json_safe_records(hist)}

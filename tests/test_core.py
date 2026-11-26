import json
import sys
from pathlib import Path

import sklearn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.alerts import compute_upcoming_alerts
from app.services.analytics import compute_analytics
from app.services.impact_severity import get_impact_severity_report
from app.services.seasonal_risk import compute_seasonal_risk


def test_seasonal_risk_ok():
    result = compute_seasonal_risk()
    assert result["status"] == "ok"
    assert result["event_count"] >= 20
    assert result["matrix"]
    assert result["peak_months"][0]["month_name"] in {"May", "October", "November"}


def test_analytics_ok():
    result = compute_analytics()
    assert result["event_count"] >= 20
    assert result["total_deaths_reported"] and result["total_deaths_reported"] > 1000
    phailin = next(row for row in result["events"] if row["cyclone_name"] == "Phailin")
    assert set(phailin["affected_states"]) == {"Odisha", "Andhra Pradesh"}
    assert phailin["source_url"].startswith("https://")
    assert phailin["data_quality_notes"]
    kerala_ockhi = next(
        row
        for row in result["state_damage"]
        if row["cyclone_name"] == "Ockhi" and row["state_or_ut"] == "Kerala"
    )
    assert kerala_ockhi["missing_persons"] == 208
    assert kerala_ockhi["injured_persons"] == 234
    assert kerala_ockhi["source_url"].startswith("https://")


def test_alerts_for_may():
    result = compute_upcoming_alerts(month=5)
    assert result["season"] == "Pre-monsoon"
    assert result["alerts"]
    assert any(row["alert_level"] == "Red Alert" for row in result["alerts"])


def test_impact_model_artifact_matches_installed_sklearn():
    result = get_impact_severity_report()
    assert result["sklearn_version"] == sklearn.__version__
    json.dumps(result, allow_nan=False)

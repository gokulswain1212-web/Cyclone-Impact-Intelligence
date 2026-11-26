"""Build seasonal risk artifacts from historical cyclone CSVs."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.seasonal_risk import export_seasonal_risk  # noqa: E402


def main() -> None:
    result = export_seasonal_risk()
    print(f"status={result['status']}")
    print(f"events={result.get('event_count')}")
    print(f"dated_exposures={result.get('dated_exposure_rows')}")
    print(f"matrix_rows={len(result.get('matrix', []))}")
    print(f"season_rows={len(result.get('by_season', []))}")
    print("peak months:")
    for row in result.get("peak_months", []):
        print(
            f"  {row['month_name']:10} season={row['season']:13} "
            f"events={row['event_count']} score={row['risk_score']}"
        )
    print("top red zones:")
    for row in result.get("top_red_zones", [])[:8]:
        print(
            f"  {row['season']:13} {row['state']:20} "
            f"level={row['risk_level']} score={row['risk_score']}"
        )
    artifacts = result.get("artifacts", {})
    for key, path in artifacts.items():
        print(f"{key}: {path}")


if __name__ == "__main__":
    main()

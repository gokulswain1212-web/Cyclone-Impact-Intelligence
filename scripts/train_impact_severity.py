"""Train impact severity model and print validation metrics."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.impact_severity import train_impact_severity  # noqa: E402


def main() -> None:
    result = train_impact_severity()
    print(f"status={result['status']}")
    print(f"trained_rows={result['trained_rows']}")
    print(f"mae_deaths={result['mae_deaths']}")
    print(f"mae_excl_outlier={result['mae_deaths_excluding_super_cyclone']}")
    print(f"class_accuracy={result['severity_class_accuracy']}")
    print(f"model={result['model_path']}")
    print("sample validation rows:")
    for row in result.get("historical", [])[:8]:
        print(
            f"  {row['cyclone_name']:20} actual={row['deaths_reported']:>7} "
            f"pred={row['predicted_deaths']:>7} "
            f"{row['actual_severity']} -> {row['predicted_severity']}"
        )


if __name__ == "__main__":
    main()

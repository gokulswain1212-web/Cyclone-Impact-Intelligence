import pandas as pd
from pathlib import Path

# Exact project data directory
data_dir = Path(
    r"C:\Users\LENOVO\Desktop\Cyclone_Impact_Intelligence\data\raw"
)

files = [
    "cyclone_event_history.csv",
    "cyclone_state_damage.csv",
    "cyclone_sources.csv",
    "cyclone_data.xlsx",
]

for filename in files:
    path = data_dir / filename

    print(f"\nChecking: {path}")

    if path.is_file():
        df = pd.read_csv(path)

        print(f"✅ {filename}")
        print("Shape:", df.shape)
        print("Columns:", df.columns.tolist())
        print("Total missing values:", df.isna().sum().sum())
    else:
        print(f"❌ File not found: {filename}")
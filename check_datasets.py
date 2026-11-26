import pandas as pd
from pathlib import Path

data_dir = Path("data")

files = [
    "cyclone_event_history.csv",
    "cyclone_state_damage.csv",
    "cyclone_sources.csv",
]

for file in files:
    path = data_dir / file

    if path.exists():
        df = pd.read_csv(path)
        print(f"\n✅ {file}")
        print("Shape:", df.shape)
        print("Columns:", df.columns.tolist())
    else:
        print(f"\n❌ Missing: {file}")

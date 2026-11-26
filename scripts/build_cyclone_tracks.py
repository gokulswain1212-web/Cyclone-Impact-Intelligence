"""Export project event tracks from the bundled annual best-track workbook."""

from __future__ import annotations

import csv
import json
import re
import zipfile
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
WORKBOOK = ROOT / "data" / "raw" / "78b4b0_Best_Tracks__Data__1982-2026_.xlsx"
EVENTS = ROOT / "data" / "raw" / "cyclone_event_history.csv"
OUTPUT = ROOT / "frontend" / "public" / "geo" / "cyclone-tracks.json"

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS = {"main": MAIN_NS, "rel": REL_NS}


def _normalize_name(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", value.lower())


def _read_shared_strings(archive: zipfile.ZipFile) -> list[str]:
    path = "xl/sharedStrings.xml"
    if path not in archive.namelist():
        return []
    root = ElementTree.fromstring(archive.read(path))
    return [
        "".join(node.text or "" for node in item.iter(f"{{{MAIN_NS}}}t"))
        for item in root
    ]


def _read_cells(row: ElementTree.Element, shared_strings: list[str]) -> dict[str, str]:
    cells: dict[str, str] = {}
    for cell in row.findall("main:c", NS):
        column = "".join(char for char in cell.attrib["r"] if char.isalpha())
        if column not in {"C", "F", "G", "O"}:
            continue
        value_node = cell.find("main:v", NS)
        value = value_node.text if value_node is not None else ""
        if cell.attrib.get("t") == "s" and value:
            value = shared_strings[int(value)]
        cells[column] = value or ""
    return cells


def build_tracks(output_path: Path = OUTPUT) -> int:
    if not WORKBOOK.exists():
        raise FileNotFoundError(f"Missing best-track workbook: {WORKBOOK}")
    if not EVENTS.exists():
        raise FileNotFoundError(f"Missing event history: {EVENTS}")

    event_names: dict[tuple[int, str], str] = {}
    with EVENTS.open(encoding="utf-8-sig", newline="") as source:
        for event in csv.DictReader(source):
            year = int(event["year"]) if event.get("year") else None
            name = (event.get("cyclone_name") or "").strip()
            if year is not None and name:
                event_names[(year, _normalize_name(name))] = name
    event_years = {year for year, _ in event_names}
    points_by_event: dict[tuple[int, str], list[list[float]]] = {}
    with zipfile.ZipFile(WORKBOOK) as archive:
        workbook = ElementTree.fromstring(archive.read("xl/workbook.xml"))
        relationships = ElementTree.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        targets = {item.attrib["Id"]: item.attrib["Target"] for item in relationships}
        shared_strings = _read_shared_strings(archive)

        for sheet in workbook.findall("main:sheets/main:sheet", NS):
            try:
                year = int(sheet.attrib["name"])
            except ValueError:
                continue
            if year not in event_years:
                continue

            target = targets[sheet.attrib[f"{{{REL_NS}}}id"]].lstrip("/")
            if not target.startswith("xl/"):
                target = f"xl/{target}"
            worksheet = ElementTree.fromstring(archive.read(target))

            for row in worksheet.findall(".//main:sheetData/main:row", NS):
                cells = _read_cells(row, shared_strings)
                name = (cells.get("C") or cells.get("O") or "").strip()
                key = (year, _normalize_name(name))
                if key not in event_names:
                    continue
                try:
                    latitude = float(cells["F"])
                    longitude = float(cells["G"])
                except (KeyError, ValueError):
                    continue
                if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
                    continue
                point = [round(latitude, 4), round(longitude, 4)]
                points = points_by_event.setdefault(key, [])
                if not points or points[-1] != point:
                    points.append(point)

    tracks = [
        {
            "name": event_names[key],
            "year": key[0],
            "points": points,
        }
        for key, points in sorted(points_by_event.items())
        if len(points) >= 2
    ]
    payload = {
        "source_file": "data/raw/78b4b0_Best_Tracks__Data__1982-2026_.xlsx",
        "note": (
            "Tracks are extracted from the workbook bundled with this project. "
            "Verify against the official cyclone report before operational use."
        ),
        "tracks": tracks,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return len(tracks)


if __name__ == "__main__":
    print(f"Exported {build_tracks()} matched cyclone tracks to {OUTPUT}")

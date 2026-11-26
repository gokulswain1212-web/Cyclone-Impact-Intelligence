import json

from scripts.build_cyclone_tracks import build_tracks


def test_exports_track_points_from_bundled_best_track_workbook(tmp_path):
    output = tmp_path / "cyclone-tracks.json"

    count = build_tracks(output)
    payload = json.loads(output.read_text(encoding="utf-8"))
    fani = next(
        track
        for track in payload["tracks"]
        if track["name"] == "Fani" and track["year"] == 2019
    )

    assert count >= 20
    assert len(fani["points"]) >= 2
    assert fani["points"][0] == [2.7, 89.7]
    assert fani["points"][-1] == [25.2, 90.7]

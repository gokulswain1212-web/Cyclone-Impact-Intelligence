import { useEffect, useState } from "react";
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import type { FeatureCollection, Geometry } from "geojson";
import { AlertTriangle, MapPin, RotateCcw } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import {
  fetchAlerts,
  fetchSeasonalRisk,
  type AlertRow,
  type RiskLevel,
  type StateTotal,
} from "../api";

type Position = [number, number];
interface StateBoundaryProperties {
  shapeName: string;
  shapeISO?: string;
}
type StateBoundaries = FeatureCollection<Geometry, StateBoundaryProperties>;

interface CycloneTrack {
  name: string;
  year: number;
  points: Position[];
}

interface TrackPayload {
  note: string;
  tracks: CycloneTrack[];
}

function isStateBoundaries(value: unknown): value is StateBoundaries {
  if (typeof value !== "object" || value === null) return false;
  const collection = value as { type?: unknown; features?: unknown };
  if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
    return false;
  }
  return collection.features.every((feature: unknown) => {
    if (typeof feature !== "object" || feature === null) return false;
    const item = feature as {
      type?: unknown;
      properties?: unknown;
      geometry?: unknown;
    };
    if (item.type !== "Feature" || typeof item.properties !== "object" || !item.properties) {
      return false;
    }
    const properties = item.properties as { shapeName?: unknown };
    if (typeof properties.shapeName !== "string") return false;
    if (typeof item.geometry !== "object" || item.geometry === null) return false;
    const geometry = item.geometry as { type?: unknown; coordinates?: unknown };
    return (
      (geometry.type === "Polygon" || geometry.type === "MultiPolygon") &&
      Array.isArray(geometry.coordinates)
    );
  });
}

function isTrackPayload(value: unknown): value is TrackPayload {
  if (typeof value !== "object" || value === null) return false;
  const payload = value as { note?: unknown; tracks?: unknown };
  if (typeof payload.note !== "string" || !Array.isArray(payload.tracks)) return false;
  return payload.tracks.every((item: unknown) => {
    if (typeof item !== "object" || item === null) return false;
    const track = item as { name?: unknown; year?: unknown; points?: unknown };
    return (
      typeof track.name === "string" &&
      typeof track.year === "number" &&
      Array.isArray(track.points) &&
      track.points.length >= 2 &&
      track.points.every(
        (point: unknown) =>
          Array.isArray(point) &&
          point.length === 2 &&
          typeof point[0] === "number" &&
          typeof point[1] === "number" &&
          Number.isFinite(point[0]) &&
          Number.isFinite(point[1]) &&
          point[0] >= -90 &&
          point[0] <= 90 &&
          point[1] >= -180 &&
          point[1] <= 180,
      )
    );
  });
}

function normalizeStateName(value: string): string {
  return value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
}

function riskColor(level?: RiskLevel): string {
  if (level === "Red") return "#ff526a";
  if (level === "Orange") return "#ffb547";
  if (level === "Yellow") return "#edd86a";
  if (level === "Green") return "#53d9f1";
  return "#344253";
}

function trackKey(track: CycloneTrack): string {
  return `${track.year}:${track.name}`;
}

function FitTrack({ track }: { track: Position[] }) {
  const map = useMap();

  function fitTrack() {
    map.fitBounds(L.latLngBounds(track), { padding: [40, 40] });
  }

  return (
    <button className="map-fit-button" onClick={fitTrack} type="button">
      <RotateCcw size={14} />
      Fit track
    </button>
  );
}

export default function CycloneMap() {
  const [boundaries, setBoundaries] = useState<StateBoundaries | null>(null);
  const [boundaryError, setBoundaryError] = useState<string | null>(null);
  const [tracks, setTracks] = useState<CycloneTrack[]>([]);
  const [trackNote, setTrackNote] = useState("");
  const [trackError, setTrackError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState("");
  const [showTrack, setShowTrack] = useState(true);
  const [states, setStates] = useState<StateTotal[]>([]);
  const [riskError, setRiskError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [alertError, setAlertError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/geo/india-states.geojson")
      .then((response) => {
        if (!response.ok) throw new Error(`Boundary data request failed (${response.status})`);
        return response.json();
      })
      .then((payload: unknown) => {
        if (!isStateBoundaries(payload)) {
          throw new Error("Boundary data has an invalid GeoJSON structure.");
        }
        if (!cancelled) setBoundaries(payload);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setBoundaryError(
            error instanceof Error ? error.message : "Could not load state boundaries.",
          );
        }
      });

    fetch("/geo/cyclone-tracks.json")
      .then((response) => {
        if (!response.ok) throw new Error(`Track data request failed (${response.status})`);
        return response.json();
      })
      .then((payload: unknown) => {
        if (!isTrackPayload(payload)) {
          throw new Error("Track data has an invalid structure.");
        }
        if (!cancelled) {
          setTracks(payload.tracks);
          setTrackNote(payload.note);
          const preferred =
            payload.tracks.find((track) => track.name.toLowerCase() === "fani") ??
            payload.tracks[0];
          if (preferred) setSelectedKey(trackKey(preferred));
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setTrackError(
            error instanceof Error ? error.message : "Could not load cyclone tracks.",
          );
        }
      });

    fetchSeasonalRisk()
      .then((payload) => {
        if (!cancelled) setStates(payload.state_totals ?? []);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setRiskError(error instanceof Error ? error.message : "Could not load risk data.");
        }
      });

    fetchAlerts()
      .then((payload) => {
        if (!cancelled) setAlerts(payload.alerts ?? []);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setAlertError(error instanceof Error ? error.message : "Could not load alert context.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedTrack = tracks.find((track) => trackKey(track) === selectedKey);
  const riskByState = new Map(
    states.map((row) => [normalizeStateName(row.state), row]),
  );
  const alertByState = new Map(
    alerts.map((row) => [normalizeStateName(row.state), row]),
  );
  const boundaryKey = `${states.length}-${alerts.length}`;

  return (
    <div className="interactive-map">
      <div className="map-toolbar">
        <label>
          <MapPin size={15} />
          <span>Historical state risk and cyclone tracks</span>
        </label>

        <select
          aria-label="Select cyclone track"
          value={selectedKey}
          onChange={(event) => setSelectedKey(event.target.value)}
          disabled={tracks.length === 0}
        >
          {tracks.length === 0 && <option value="">No tracks available</option>}
          {tracks.map((track) => (
            <option key={trackKey(track)} value={trackKey(track)}>
              {track.name} ({track.year})
            </option>
          ))}
        </select>

        <button
          type="button"
          className={`map-toggle ${showTrack ? "selected" : ""}`}
          onClick={() => setShowTrack((value) => !value)}
          disabled={!selectedTrack}
        >
          {showTrack ? "Hide track" : "Show track"}
        </button>
      </div>

      <div className="map-canvas">
        <MapContainer
          center={[22, 79]}
          zoom={4}
          scrollWheelZoom={true}
          className="leaflet-map"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {boundaries && (
            <GeoJSON
              key={boundaryKey}
              data={boundaries}
              style={(feature) => {
                const name = feature?.properties?.shapeName;
                const risk = typeof name === "string"
                  ? riskByState.get(normalizeStateName(name))
                  : undefined;
                return {
                  color: "#0a0e14",
                  weight: 1,
                  fillColor: riskColor(risk?.risk_level),
                  fillOpacity: risk ? 0.72 : 0.28,
                };
              }}
              onEachFeature={(feature, layer) => {
                const stateName = String(feature.properties?.shapeName ?? "Unknown state");
                const risk = riskByState.get(normalizeStateName(stateName));
                const alert = alertByState.get(normalizeStateName(stateName));
                const content = document.createElement("div");
                const title = document.createElement("strong");
                title.textContent = stateName;
                content.appendChild(title);
                content.appendChild(document.createElement("br"));
                content.appendChild(
                  document.createTextNode(
                    risk
                      ? `Historical risk: ${risk.risk_level} (${risk.event_count} event exposures)`
                      : "No matched historical risk records in this sample.",
                  ),
                );
                if (alert) {
                  content.appendChild(document.createElement("br"));
                  content.appendChild(
                    document.createTextNode(
                      `${alert.month_name} historical readiness: ${alert.alert_level}`,
                    ),
                  );
                }
                layer.bindPopup(content);
                layer.bindTooltip(stateName);
              }}
            />
          )}

          {showTrack && selectedTrack && (
            <>
              <Polyline
                positions={selectedTrack.points}
                pathOptions={{ color: "#e94f66", weight: 4 }}
              />
              {[selectedTrack.points[0], selectedTrack.points[selectedTrack.points.length - 1]].map(
                (point, index) => (
                  <CircleMarker
                    key={`${trackKey(selectedTrack)}-${index}`}
                    center={point}
                    radius={5}
                    pathOptions={{
                      color: "#ffffff",
                      weight: 2,
                      fillColor: "#ff526a",
                      fillOpacity: 1,
                    }}
                  >
                    <Popup>
                      <strong>
                        {selectedTrack.name} ({selectedTrack.year})
                      </strong>
                      <br />
                      {index === 0 ? "First" : "Last"} listed track position
                    </Popup>
                  </CircleMarker>
                ),
              )}
              <FitTrack track={selectedTrack.points} />
            </>
          )}
        </MapContainer>
      </div>

      {(!boundaries || boundaryError || trackError || riskError || alertError) && (
        <div className={boundaryError || trackError || riskError || alertError
          ? "map-data-status error"
          : "map-data-status"}
        >
          {boundaryError || trackError || riskError || alertError ? (
            <>
              <AlertTriangle size={15} />
              <span>
                {[boundaryError, trackError, riskError, alertError]
                  .filter(Boolean)
                  .join(" ")}
              </span>
            </>
          ) : (
            <span>Loading map boundaries and historical data…</span>
          )}
        </div>
      )}

      <div className="map-risk-legend" aria-label="Historical risk legend">
        <strong>Historical state risk</strong>
        {[
          ["Red", "#ff526a"],
          ["Orange", "#ffb547"],
          ["Yellow", "#edd86a"],
          ["Green", "#53d9f1"],
          ["No matched records", "#344253"],
        ].map(([label, color]) => (
          <span key={label}>
            <i style={{ backgroundColor: color }} />
            {label}
          </span>
        ))}
      </div>

      <p className="map-disclaimer">
        State boundaries:{" "}
        <a href="https://www.geoboundaries.org/" target="_blank" rel="noreferrer">
          geoBoundaries
        </a>{" "}
        (2011, sourced from{" "}
        <a href="https://projects.datameet.org/maps/states/" target="_blank" rel="noreferrer">
          DataMeet India
        </a>
        ; CC BY 2.5 India). {trackNote} This is not an official warning
        product.
      </p>
    </div>
  );
}

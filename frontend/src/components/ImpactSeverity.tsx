import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Activity, AlertTriangle, Crosshair } from "lucide-react";

import {
  fetchImpactSeverity,
  predictImpactSeverity,
  type ImpactPredictResponse,
  type ImpactSeverityResponse,
} from "../api";

const INTENSITY_OPTIONS = [
  "Cyclonic Storm",
  "Severe Cyclonic Storm",
  "Very Severe Cyclonic Storm",
  "Extremely Severe Cyclonic Storm",
  "Super Cyclonic Storm",
];

const STATE_OPTIONS = [
  "Odisha",
  "Andhra Pradesh",
  "West Bengal",
  "Tamil Nadu",
  "Gujarat",
  "Maharashtra",
  "Kerala",
  "Karnataka",
  "Goa",
  "Puducherry",
];

function severityClass(label: string): string {
  return `risk-pill ${label.toLowerCase()}`;
}

export default function ImpactSeverity() {
  const [report, setReport] = useState<ImpactSeverityResponse | null>(null);
  const [prediction, setPrediction] = useState<ImpactPredictResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);

  const [intensity, setIntensity] = useState("Very Severe Cyclonic Storm");
  const [state, setState] = useState("Odisha");
  const [wind, setWind] = useState("150");
  const [month, setMonth] = useState("10");

  useEffect(() => {
    let cancelled = false;
    fetchImpactSeverity()
      .then((payload) => {
        if (!cancelled) setReport(payload);
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(
            err.message.includes("Failed to fetch")
              ? "Backend offline. Start API on port 8000."
              : err.message,
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function onPredict(event: FormEvent) {
    event.preventDefault();
    setPredicting(true);
    setError(null);
    try {
      const result = await predictImpactSeverity({
        imd_intensity_category: intensity,
        state,
        max_wind_speed_kmh: wind ? Number(wind) : null,
        month: month ? Number(month) : null,
      });
      setPrediction(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prediction failed");
    } finally {
      setPredicting(false);
    }
  }

  return (
    <section className="impact-severity">
      <div className="seasonal-toolbar">
        <div>
          <div className="panel-kicker">IMPACT SEVERITY MODEL</div>
          <h2>Potential consequences from intensity &amp; geography</h2>
          <p>
            Estimates deaths severity class using IMD category, wind, season,
            and state history — checked against verified past events.
          </p>
        </div>
      </div>

      {loading && <div className="seasonal-status">Training / loading model…</div>}
      {error && (
        <div className="seasonal-status error">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {!loading && report && (
        <>
          <div className="seasonal-stats">
            <article>
              <Activity size={18} />
              <div>
                <span>Trained events</span>
                <strong>{report.trained_rows}</strong>
              </div>
            </article>
            <article>
              <Crosshair size={18} />
              <div>
                <span>MAE (excl. 1999 outlier)</span>
                <strong>{report.mae_deaths_excluding_super_cyclone}</strong>
              </div>
            </article>
            <article>
              <AlertTriangle size={18} />
              <div>
                <span>Exact / adjacent class accuracy</span>
                <strong>
                  {Math.round((report.severity_class_accuracy ?? 0) * 100)}% /{" "}
                  {Math.round((report.adjacent_class_accuracy ?? 0) * 100)}%
                </strong>
              </div>
            </article>
          </div>

          <div className="seasonal-grid">
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <div className="panel-kicker">SCENARIO ESTIMATE</div>
                  <h2>Predict impact severity</h2>
                </div>
              </div>

              <form className="impact-form" onSubmit={onPredict}>
                <label>
                  IMD intensity
                  <select
                    value={intensity}
                    onChange={(e) => setIntensity(e.target.value)}
                  >
                    {INTENSITY_OPTIONS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  State
                  <select value={state} onChange={(e) => setState(e.target.value)}>
                    {STATE_OPTIONS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Max wind (km/h)
                  <input
                    type="number"
                    min={0}
                    value={wind}
                    onChange={(e) => setWind(e.target.value)}
                    placeholder="optional"
                  />
                </label>

                <label>
                  Month
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                  />
                </label>

                <button type="submit" disabled={predicting}>
                  {predicting ? "Estimating…" : "Estimate severity"}
                </button>
              </form>

              {prediction && (
                <div className="prediction-card">
                  <div>
                    <span>Predicted deaths</span>
                    <strong>{prediction.predicted_deaths}</strong>
                  </div>
                  <div>
                    <span>Severity class</span>
                    <strong className={severityClass(prediction.severity_class)}>
                      {prediction.severity_class}
                    </strong>
                  </div>
                  <div>
                    <span>People affected (mn, order-of-magnitude)</span>
                    <strong>{prediction.estimated_people_million ?? "—"}</strong>
                  </div>
                  <div>
                    <span>Economic class</span>
                    <strong>{prediction.economic_class ?? "—"}</strong>
                  </div>
                  <p>{prediction.interpretation}</p>
                </div>
              )}
            </article>

            <article className="panel">
              <div className="panel-heading">
                <div>
                  <div className="panel-kicker">HISTORICAL CHECK</div>
                  <h2>Predicted vs verified deaths</h2>
                </div>
              </div>

              <div className="risk-table-wrap">
                <table className="risk-table">
                  <thead>
                    <tr>
                      <th>Cyclone</th>
                      <th>State</th>
                      <th>Actual</th>
                      <th>Predicted</th>
                      <th>Match</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(report.historical ?? []).slice(0, 12).map((row) => (
                      <tr key={`${row.cyclone_name}-${row.year}`}>
                        <td>{row.cyclone_name}</td>
                        <td>{row.state}</td>
                        <td>
                          {row.deaths_reported}{" "}
                          <span className={severityClass(row.actual_severity)}>
                            {row.actual_severity}
                          </span>
                        </td>
                        <td>
                          {row.predicted_deaths}{" "}
                          <span className={severityClass(row.predicted_severity)}>
                            {row.predicted_severity}
                          </span>
                        </td>
                        <td>{row.severity_match ? "Yes" : "No"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </div>

          {report.disclaimer && (
            <p className="seasonal-disclaimer">{report.disclaimer}</p>
          )}
          <p className="seasonal-disclaimer">
            Rainfall, storm surge, flooding, and live forecast conditions are
            not model inputs because the historical training set has no
            verified labels for them. Do not treat this estimate as a weather
            forecast or evacuation guidance.
          </p>
        </>
      )}
    </section>
  );
}

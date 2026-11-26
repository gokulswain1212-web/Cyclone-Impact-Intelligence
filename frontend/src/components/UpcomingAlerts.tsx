import { useEffect, useState } from "react";
import { AlertTriangle, Bell } from "lucide-react";

import { fetchAlerts, type AlertsResponse } from "../api";

function alertClass(level: string): string {
  if (level === "Red Alert") return "risk-pill red";
  if (level === "Alert") return "risk-pill orange";
  if (level === "Watch") return "risk-pill yellow";
  return "risk-pill green";
}

export default function UpcomingAlerts() {
  const [month, setMonth] = useState<number>(new Date().getMonth() + 1);
  const [data, setData] = useState<AlertsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAlerts(month)
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, [month]);

  if (error) {
    return (
      <div className="seasonal-status error">
        <AlertTriangle size={16} />
        <span>{error}</span>
      </div>
    );
  }
  if (!data) return <div className="seasonal-status">Scoring upcoming alerts…</div>;

  return (
    <section className="seasonal-risk">
      <div className="seasonal-toolbar">
        <div>
          <div className="panel-kicker">UPCOMING STATE ALERTS</div>
          <h2>
            {data.month_name} · {data.season}
          </h2>
          <p>
            Historical season readiness if a {data.scenario_intensity} formed
            this month. Not a live IMD warning.
          </p>
        </div>
        <label className="month-picker">
          Month
          <input
            type="number"
            min={1}
            max={12}
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="seasonal-stats">
        <article>
          <Bell size={18} />
          <div>
            <span>Red-alert states</span>
            <strong>{data.priority_states.length}</strong>
          </div>
        </article>
        <article>
          <Bell size={18} />
          <div>
            <span>Priority list</span>
            <strong className="priority-names">
              {data.priority_states.slice(0, 3).join(", ") || "None"}
            </strong>
          </div>
        </article>
      </div>

      <article className="panel">
        <div className="risk-table-wrap">
          <table className="risk-table">
            <thead>
              <tr>
                <th>State</th>
                <th>Alert</th>
                <th>Month score</th>
                <th>If landfall</th>
                <th>Past cyclones</th>
              </tr>
            </thead>
            <tbody>
              {data.alerts.map((row) => (
                <tr key={row.state}>
                  <td>{row.state}</td>
                  <td>
                    <span className={alertClass(row.alert_level)}>{row.alert_level}</span>
                  </td>
                  <td>{row.month_risk_score}</td>
                  <td>
                    {row.severity_if_vscs
                      ? `${row.severity_if_vscs} · ${row.predicted_deaths_if_landfall} deaths · ${row.economic_class_if_landfall}`
                      : "—"}
                  </td>
                  <td>{row.historical_cyclones.slice(0, 3).join(", ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>

      {data.disclaimer && <p className="seasonal-disclaimer">{data.disclaimer}</p>}
    </section>
  );
}

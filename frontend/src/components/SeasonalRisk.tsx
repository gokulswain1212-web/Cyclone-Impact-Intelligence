import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarRange,
  MapPinned,
  ShieldAlert,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  fetchAnalytics,
  fetchSeasonalRisk,
  type EventImpactRow,
  type RiskLevel,
  type SeasonStateRisk,
  type SeasonalRiskResponse,
} from "../api";

const SEASONS = ["All", "Pre-monsoon", "Monsoon", "Post-monsoon", "Winter"];

function levelClass(level: RiskLevel): string {
  return `risk-pill ${level.toLowerCase()}`;
}

export default function SeasonalRisk() {
  const [season, setSeason] = useState("All");
  const [data, setData] = useState<SeasonalRiskResponse | null>(null);
  const [annualEvents, setAnnualEvents] = useState<EventImpactRow[]>([]);
  const [annualError, setAnnualError] = useState<string | null>(null);
  const [trendState, setTrendState] = useState("");
  const [requestError, setRequestError] = useState<{
    season: string;
    message: string;
  } | null>(null);
  const [loadedSeason, setLoadedSeason] = useState<string | null>(null);
  const loading = loadedSeason !== season;
  const error = requestError?.season === season ? requestError.message : null;

  useEffect(() => {
    let cancelled = false;
    const selected = season === "All" ? undefined : season;
    fetchSeasonalRisk(selected)
      .then((payload) => {
        if (!cancelled) {
          setData(payload);
          setRequestError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setRequestError({
            season,
            message: err.message.includes("Failed to fetch")
              ? "Backend offline. Start API on port 8000."
              : err.message,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedSeason(season);
      });

    return () => {
      cancelled = true;
    };
  }, [season]);

  useEffect(() => {
    fetchAnalytics()
      .then((payload) => setAnnualEvents(payload.events))
      .catch((err: Error) => setAnnualError(err.message));
  }, []);

  const chartData = useMemo(() => {
    if (!data) return [];
    return [...(data.month_totals ?? data.peak_months ?? [])]
      .sort((a, b) => a.month - b.month)
      .map((row) => ({
        name: row.month_name.slice(0, 3),
        full: row.month_name,
        score: row.risk_score,
        events: row.event_count,
        season: row.season,
      }));
  }, [data]);

  const redZones: SeasonStateRisk[] = data?.top_red_zones ?? [];
  const seasonRows = data?.by_season ?? [];
  const annualStates = useMemo(
    () =>
      [...new Set(annualEvents.flatMap((row) => row.affected_states ?? []))].sort(),
    [annualEvents],
  );
  const annualTrend = useMemo(() => {
    const counts = new Map<number, number>();
    for (const event of annualEvents) {
      if (event.year == null) continue;
      if (
        trendState &&
        !(event.affected_states ?? []).includes(trendState)
      ) {
        continue;
      }
      counts.set(event.year, (counts.get(event.year) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort(([yearA], [yearB]) => yearA - yearB)
      .map(([year, event_count]) => ({ year, event_count }));
  }, [annualEvents, trendState]);

  return (
    <section className="seasonal-risk">
      <div className="seasonal-toolbar">
        <div>
          <div className="panel-kicker">SEASONAL RISK MODEL</div>
          <h2>Month &amp; State Red Zones</h2>
          <p>
            Historical frequency weighted by IMD intensity. Not an official
            forecast.
          </p>
        </div>

        <div className="season-filters">
          {SEASONS.map((item) => (
            <button
              key={item}
              type="button"
              className={`season-chip ${season === item ? "active" : ""}`}
              onClick={() => setSeason(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {loading && <div className="seasonal-status">Loading seasonal risk…</div>}
      {error && (
        <div className="seasonal-status error">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && data && (
        <>
          <div className="seasonal-stats">
            <article>
              <CalendarRange size={18} />
              <div>
                <span>Events in sample</span>
                <strong>{data.event_count}</strong>
              </div>
            </article>
            <article>
              <MapPinned size={18} />
              <div>
                <span>Dated exposures</span>
                <strong>{data.dated_exposure_rows}</strong>
              </div>
            </article>
            <article>
              <ShieldAlert size={18} />
              <div>
                <span>Red zone rows</span>
                <strong>{redZones.length}</strong>
              </div>
            </article>
          </div>

          <article className="panel annual-trend-panel">
            <div className="panel-heading">
              <div>
                <div className="panel-kicker">ANNUAL FREQUENCY</div>
                <h2>{trendState || "All India"} historical cyclone count by year</h2>
              </div>
              <label className="trend-state-picker">
                State
                <select
                  value={trendState}
                  onChange={(event) => setTrendState(event.target.value)}
                >
                  <option value="">All India</option>
                  {annualStates.map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {annualError ? (
              <div className="seasonal-status error">
                <AlertTriangle size={16} />
                <span>Could not load annual frequency: {annualError}</span>
              </div>
            ) : annualTrend.length === 0 ? (
              <div className="seasonal-status">No dated annual records are available.</div>
            ) : (
              <div className="seasonal-chart">
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={annualTrend}>
                    <CartesianGrid stroke="#243141" vertical={false} />
                    <XAxis dataKey="year" stroke="#8aa0b8" tick={{ fontSize: 11 }} />
                    <YAxis
                      allowDecimals={false}
                      stroke="#8aa0b8"
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#121a24",
                        border: "1px solid #314455",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="event_count"
                      name="Historical cyclones"
                      stroke="#35d7f3"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="seasonal-disclaimer">
              Counts use dated event records in the starter dataset, not a complete
              census of all cyclones. For a state, an event is counted when the
              source region identifies that state.
            </p>
          </article>

          <div className="seasonal-grid">
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <div className="panel-kicker">PEAK MONTHS</div>
                  <h2>India-wide seasonal intensity</h2>
                </div>
              </div>

              <div className="seasonal-chart">
                {chartData.length === 0 ? (
                  <p className="empty-note">No dated month totals for this filter.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={chartData}>
                      <CartesianGrid stroke="#243141" vertical={false} />
                      <XAxis dataKey="name" stroke="#8aa0b8" tick={{ fontSize: 11 }} />
                      <YAxis stroke="#8aa0b8" tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          background: "#121a24",
                          border: "1px solid #314455",
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                        formatter={(value, key) => [
                          value ?? 0,
                          key === "score" ? "Risk score" : "Events",
                        ]}
                        labelFormatter={(_, payload) =>
                          payload?.[0]?.payload?.full ?? ""
                        }
                      />
                      <Bar dataKey="score" fill="#35d7f3" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="peak-list">
                {(data.peak_months ?? []).slice(0, 5).map((row) => (
                  <div className="peak-row" key={row.month_name}>
                    <strong>{row.month_name}</strong>
                    <span>{row.season}</span>
                    <span>{row.event_count} events</span>
                    <em>score {row.risk_score}</em>
                  </div>
                ))}
              </div>
            </article>

            <article className="panel">
              <div className="panel-heading">
                <div>
                  <div className="panel-kicker">RED ZONES</div>
                  <h2>Highest season × state risk</h2>
                </div>
              </div>

              <div className="red-zone-list">
                {redZones.length === 0 && (
                  <p className="empty-note">No Red-level zones for this filter.</p>
                )}
                {redZones.map((row) => (
                  <div
                    className="red-zone-row"
                    key={`${row.season}-${row.state}`}
                  >
                    <div>
                      <strong>{row.state}</strong>
                      <p>
                        {row.season} · {row.active_months.join(", ")}
                      </p>
                    </div>
                    <span className={levelClass(row.risk_level)}>
                      {row.risk_level}
                    </span>
                    <div className="red-zone-meta">
                      <span>{row.event_count} events</span>
                      <em>{row.risk_score}</em>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </div>

          <article className="panel matrix-panel">
            <div className="panel-heading">
              <div>
                <div className="panel-kicker">STATE × SEASON MATRIX</div>
                <h2>Historical exposure table</h2>
              </div>
            </div>

            <div className="risk-table-wrap">
              <table className="risk-table">
                <thead>
                  <tr>
                    <th>Season</th>
                    <th>State</th>
                    <th>Events</th>
                    <th>Score</th>
                    <th>Level</th>
                    <th>Active months</th>
                  </tr>
                </thead>
                <tbody>
                  {seasonRows.map((row) => (
                    <tr key={`${row.season}-${row.state}`}>
                      <td>{row.season}</td>
                      <td>{row.state}</td>
                      <td>{row.event_count}</td>
                      <td>{row.risk_score}</td>
                      <td>
                        <span className={levelClass(row.risk_level)}>
                          {row.risk_level}
                        </span>
                      </td>
                      <td>{row.active_months.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          {data.disclaimer && (
            <p className="seasonal-disclaimer">{data.disclaimer}</p>
          )}
        </>
      )}
    </section>
  );
}

import { useEffect, useState } from "react";
import { AlertTriangle, Users } from "lucide-react";

import { fetchAnalytics, type AnalyticsResponse } from "../api";
import DataFilters from "./DataFilters";
import SourceLink from "./SourceLink";

type HumanImpactFilters = { state: string; year: string; cyclone: string };

function sumKnown<T>(rows: T[], getValue: (row: T) => number | null | undefined) {
  const values = rows
    .map(getValue)
    .filter((value): value is number => value != null && Number.isFinite(value));
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
}

function display(value: number | null) {
  return value == null ? "—" : value.toLocaleString();
}

export default function HumanImpact() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<HumanImpactFilters>({
    state: "",
    year: "",
    cyclone: "",
  });

  useEffect(() => {
    fetchAnalytics()
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  if (error) {
    return (
      <div className="seasonal-status error">
        <AlertTriangle size={16} />
        <span>{error}</span>
      </div>
    );
  }
  if (!data) return <div className="seasonal-status">Loading human impact…</div>;

  const states = [...new Set([
    ...data.events.flatMap((row) => row.affected_states ?? (row.state ? [row.state] : [])),
    ...data.state_damage.map((row) => row.state_or_ut),
  ])].sort();
  const years = [...new Set([
    ...data.events.map((row) => row.year),
    ...data.state_damage.map((row) => row.year),
  ])]
    .filter((year): year is number => year != null)
    .sort((a, b) => b - a)
    .map(String);
  const cyclones = [...new Set([
    ...data.events.map((row) => row.cyclone_name),
    ...data.state_damage.map((row) => row.cyclone_name),
  ])].sort();
  const matchesFilters = (
    row: { year: number | null; cyclone_name: string },
    rowStates: string[],
  ) =>
    (!filters.state || rowStates.includes(filters.state)) &&
    (!filters.year || String(row.year ?? "") === filters.year) &&
    (!filters.cyclone || row.cyclone_name === filters.cyclone);
  const filteredEvents = data.events.filter((row) =>
    matchesFilters(row, row.affected_states ?? (row.state ? [row.state] : [])),
  );
  const filteredStateRows = data.state_damage.filter((row) =>
    matchesFilters(row, [row.state_or_ut]),
  );
  const reportedDeaths = sumKnown(filteredEvents, (row) => row.deaths_reported);
  const peopleExposed = sumKnown(
    filteredEvents,
    (row) => row.people_exposed_million,
  );
  const stateDeaths = sumKnown(filteredStateRows, (row) => row.deaths);

  return (
    <section className="seasonal-risk">
      <DataFilters
        {...filters}
        states={states}
        years={years}
        cyclones={cyclones}
        onStateChange={(state) => setFilters((current) => ({ ...current, state }))}
        onYearChange={(year) => setFilters((current) => ({ ...current, year }))}
        onCycloneChange={(cyclone) =>
          setFilters((current) => ({ ...current, cyclone }))
        }
      />
      <div className="seasonal-stats">
        <article>
          <Users size={18} />
          <div>
            <span>Reported event deaths</span>
            <strong>{display(reportedDeaths)}</strong>
          </div>
        </article>
        <article>
          <Users size={18} />
          <div>
            <span>Deaths in filtered state reports</span>
            <strong>{display(stateDeaths)}</strong>
          </div>
        </article>
        <article>
          <Users size={18} />
          <div>
            <span>People exposed (million, reported)</span>
            <strong>{display(peopleExposed)}</strong>
          </div>
        </article>
      </div>

      <article className="panel">
        <div className="panel-heading">
          <div>
            <div className="panel-kicker">EVENT HUMAN IMPACT</div>
            <h2>Deaths and exposure by cyclone</h2>
          </div>
        </div>
        <div className="risk-table-wrap">
          <table className="risk-table">
            <thead>
              <tr>
                <th>Cyclone</th>
                <th>Year</th>
                <th>State</th>
                <th>Deaths</th>
                <th>Exposed (mn)</th>
                <th>Deaths / mn</th>
                <th>Source / data note</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.map((row) => (
                <tr key={`${row.cyclone_name}-${row.year}`}>
                  <td>{row.cyclone_name}</td>
                  <td>{row.year}</td>
                  <td>
                    {(row.affected_states ?? (row.state ? [row.state] : [])).join(", ") || "—"}
                  </td>
                  <td>{row.deaths_reported ?? "—"}</td>
                  <td>{row.people_exposed_million ?? "—"}</td>
                  <td>{row.deaths_per_million_affected ?? "—"}</td>
                  <td className="source-cell">
                    <SourceLink url={row.source_url} />
                    {row.data_quality_notes && <small>{row.data_quality_notes}</small>}
                  </td>
                </tr>
              ))}
              {filteredEvents.length === 0 && (
                <tr>
                  <td colSpan={7}>No event records match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </article>

      <article className="panel">
        <div className="panel-heading">
          <div>
            <div className="panel-kicker">STATE-LEVEL HUMAN IMPACT</div>
            <h2>Deaths, injuries, missing people, and affected population</h2>
          </div>
        </div>
        <div className="risk-table-wrap">
          <table className="risk-table">
            <thead>
              <tr>
                <th>Cyclone</th>
                <th>Year</th>
                <th>State</th>
                <th>Deaths</th>
                <th>Missing</th>
                <th>Injured</th>
                <th>People affected</th>
                <th>Source / data note</th>
              </tr>
            </thead>
            <tbody>
              {filteredStateRows.map((row) => (
                <tr key={`${row.cyclone_name}-${row.year}-${row.state_or_ut}`}>
                  <td>{row.cyclone_name}</td>
                  <td>{row.year ?? "—"}</td>
                  <td>{row.state_or_ut}</td>
                  <td>{row.deaths ?? "—"}</td>
                  <td>{row.missing_persons ?? "—"}</td>
                  <td>{row.injured_persons ?? "—"}</td>
                  <td>{row.people_affected ?? "—"}</td>
                  <td className="source-cell">
                    <SourceLink url={row.source_url} />
                    {row.source_notes && <small>{row.source_notes}</small>}
                    {row.data_status && <small>{row.data_status}</small>}
                  </td>
                </tr>
              ))}
              {filteredStateRows.length === 0 && (
                <tr>
                  <td colSpan={8}>No state-level impact records match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </article>

      {data.note && <p className="seasonal-disclaimer">{data.note}</p>}
    </section>
  );
}

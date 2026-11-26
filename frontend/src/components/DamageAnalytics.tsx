import { useEffect, useState } from "react";
import { AlertTriangle, BarChart3 } from "lucide-react";

import { fetchAnalytics, type AnalyticsResponse } from "../api";
import DataFilters from "./DataFilters";
import SourceLink from "./SourceLink";

type DamageFilters = { state: string; year: string; cyclone: string };

function sumKnown<T>(rows: T[], getValue: (row: T) => number | null | undefined) {
  const values = rows
    .map(getValue)
    .filter((value): value is number => value != null && Number.isFinite(value));
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
}

function display(value: number | null) {
  return value == null ? "—" : value.toLocaleString();
}

export default function DamageAnalytics() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<DamageFilters>({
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
  if (!data) return <div className="seasonal-status">Loading damage records…</div>;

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
  const filteredDamage = data.state_damage.filter((row) =>
    matchesFilters(row, [row.state_or_ut]),
  );
  const economicEvents = filteredEvents.filter(
    (row) => row.economic_damage_usd_million != null,
  );
  const reportedDeaths = sumKnown(filteredEvents, (row) => row.deaths_reported);
  const peopleAffected = sumKnown(
    filteredEvents,
    (row) => row.people_affected_million,
  );
  const housesDamaged = sumKnown(
    filteredDamage,
    (row) => row.houses_damaged_total,
  );
  const cropArea = sumKnown(filteredDamage, (row) => row.crop_area_affected_ha);
  const economicLossUsd = sumKnown(
    filteredEvents,
    (row) => row.economic_damage_usd_million,
  );
  const economicLossInr = sumKnown(
    filteredDamage,
    (row) => row.economic_loss_inr_crore,
  );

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
          <BarChart3 size={18} />
          <div>
            <span>Reported deaths</span>
            <strong>{display(reportedDeaths)}</strong>
          </div>
        </article>
        <article>
          <BarChart3 size={18} />
          <div>
            <span>People affected (million, reported)</span>
            <strong>{display(peopleAffected)}</strong>
          </div>
        </article>
        <article>
          <BarChart3 size={18} />
          <div>
            <span>Houses damaged (state reports)</span>
            <strong>{display(housesDamaged)}</strong>
          </div>
        </article>
        <article>
          <BarChart3 size={18} />
          <div>
            <span>Crop area affected (ha)</span>
            <strong>{display(cropArea)}</strong>
          </div>
        </article>
        <article>
          <BarChart3 size={18} />
          <div>
            <span>Economic loss (USD million)</span>
            <strong>{display(economicLossUsd)}</strong>
          </div>
        </article>
        <article>
          <BarChart3 size={18} />
          <div>
            <span>Economic loss (INR crore, state reports)</span>
            <strong>{display(economicLossInr)}</strong>
          </div>
        </article>
      </div>

      <p className="seasonal-disclaimer">
        Totals include only available reported values. USD event estimates and
        INR state reports are shown separately and are not added together.
      </p>

      <article className="panel">
        <div className="panel-heading">
          <div>
            <div className="panel-kicker">VERIFIED EVENT LOSSES</div>
            <h2>Economic damage where sources exist</h2>
          </div>
        </div>
        <div className="risk-table-wrap">
          <table className="risk-table">
            <thead>
              <tr>
                <th>Cyclone</th>
                <th>Year</th>
                <th>Deaths</th>
                <th>People affected (mn)</th>
                <th>USD million</th>
                <th>Source / data note</th>
              </tr>
            </thead>
            <tbody>
              {economicEvents.map((row) => (
                <tr key={`${row.cyclone_name}-econ`}>
                  <td>{row.cyclone_name}</td>
                  <td>{row.year}</td>
                  <td>{row.deaths_reported ?? "—"}</td>
                  <td>{row.people_affected_million ?? "—"}</td>
                  <td>{row.economic_damage_usd_million}</td>
                  <td className="source-cell">
                    <SourceLink url={row.source_url} />
                    {row.data_quality_notes && <small>{row.data_quality_notes}</small>}
                  </td>
                </tr>
              ))}
              {economicEvents.length === 0 && (
                <tr>
                  <td colSpan={6}>No reported event-level losses match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </article>

      <article className="panel">
        <div className="panel-heading">
          <div>
            <div className="panel-kicker">STATE DAMAGE REPORTS</div>
            <h2>State-level reported losses</h2>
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
                <th>People affected</th>
                <th>Houses</th>
                <th>Crops (ha)</th>
                <th>Economic loss (INR crore)</th>
                <th>Source / data note</th>
              </tr>
            </thead>
            <tbody>
              {filteredDamage.map((row) => (
                <tr key={`${row.cyclone_name}-${row.state_or_ut}`}>
                  <td>{row.cyclone_name}</td>
                  <td>{row.year ?? "—"}</td>
                  <td>{row.state_or_ut}</td>
                  <td>{row.deaths ?? "—"}</td>
                  <td>{row.people_affected ?? "—"}</td>
                  <td>{row.houses_damaged_total ?? "—"}</td>
                  <td>{row.crop_area_affected_ha ?? "—"}</td>
                  <td>{row.economic_loss_inr_crore ?? "—"}</td>
                  <td className="source-cell">
                    <SourceLink url={row.source_url} />
                    {row.source_notes && <small>{row.source_notes}</small>}
                    {row.data_status && <small>{row.data_status}</small>}
                  </td>
                </tr>
              ))}
              {filteredDamage.length === 0 && (
                <tr>
                  <td colSpan={9}>No state damage records match these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}

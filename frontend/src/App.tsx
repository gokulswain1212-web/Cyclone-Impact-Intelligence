import { lazy, Suspense, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  CloudLightning,
  Compass,
  Globe2,
  LayoutDashboard,
  Map,
  ShieldCheck,
  Users,
  Wind,
} from "lucide-react";

import "./App.css";
import { fetchOverview, type OverviewResponse } from "./api";

const CycloneMap = lazy(() => import("./components/CycloneMap"));
const DamageAnalytics = lazy(() => import("./components/DamageAnalytics"));
const HumanImpact = lazy(() => import("./components/HumanImpact"));
const ImpactSeverity = lazy(() => import("./components/ImpactSeverity"));
const Preparedness = lazy(() => import("./components/Preparedness"));
const SeasonalRisk = lazy(() => import("./components/SeasonalRisk"));
const UpcomingAlerts = lazy(() => import("./components/UpcomingAlerts"));

type NavKey =
  | "Overview"
  | "Cyclone Risk Map"
  | "Damage Analysis"
  | "Cyclone Frequency & Trends"
  | "Death & Human Impact"
  | "Disaster Preparedness & Help";

const navigation: { label: NavKey; icon: typeof LayoutDashboard }[] = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Cyclone Risk Map", icon: Map },
  { label: "Damage Analysis", icon: BarChart3 },
  { label: "Cyclone Frequency & Trends", icon: Wind },
  { label: "Death & Human Impact", icon: Users },
  { label: "Disaster Preparedness & Help", icon: ShieldCheck },
];

function App() {
  const [activeNav, setActiveNav] = useState<NavKey>("Overview");
  const [overview, setOverview] = useState<OverviewResponse | null>(null);

  useEffect(() => {
    fetchOverview()
      .then(setOverview)
      .catch(() => setOverview(null));
  }, []);

  const stats = [
    {
      label: "Historical Cyclones",
      value: overview?.historical_cyclones?.toString() ?? "—",
      note: overview ? "Verified event sample" : "Start backend to load",
      icon: Wind,
      color: "cyan",
    },
    {
      label: "High-Risk Regions",
      value: overview?.high_risk_regions?.toString() ?? "—",
      note: "Season × state Red zones",
      icon: AlertTriangle,
      color: "orange",
    },
    {
      label: "This month",
      value: overview?.current_month ?? "—",
      note: overview?.priority_alert_states?.length
        ? `Red alert: ${overview.priority_alert_states.slice(0, 2).join(", ")}`
        : overview?.current_season ?? "Awaiting alerts",
      icon: Bell,
      color: "purple",
    },
    {
      label: "Data Status",
      value: overview ? "Live" : "Setup",
      note: overview?.data_status ?? "Data integration pending",
      icon: Activity,
      color: "green",
    },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <CloudLightning size={25} />
          </div>
          <div>
            <h2>
              Cyclone<span>IQ</span>
            </h2>
            <p>IMPACT INTELLIGENCE</p>
          </div>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav className="navigation">
          {navigation.map(({ label, icon: Icon }) => (
            <button
              className={`nav-item ${activeNav === label ? "active" : ""}`}
              key={label}
              type="button"
              onClick={() => setActiveNav(label)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {label === "Cyclone Frequency & Trends" && <span className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="status-indicator" />
          <div>
            <strong>Intelligence system</strong>
            <p>{overview ? "Models online" : "Connect API for live risk"}</p>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-separator">/</span>
            <strong>{activeNav}</strong>
          </div>
          <div className="topbar-right">
            <span className="live-indicator" />
            <span className="system-status">
              {overview ? "MODELS ONLINE" : "DEVELOPMENT MODE"}
            </span>
            <div className="avatar">CI</div>
          </div>
        </header>

        <Suspense fallback={<div className="page-loading">Loading dashboard page…</div>}>
        {activeNav === "Cyclone Frequency & Trends" && (
          <section className="page-body">
            <section className="page-heading">
              <div>
                <div className="eyebrow">
                  <Compass size={14} />
                  HISTORICAL FREQUENCY & TRENDS
                </div>
                <h1>When and where cyclones have occurred</h1>
                <p>
                  Compare annual state-level event counts with the seasonal
                  pattern in the researched historical sample.
                </p>
              </div>
            </section>
            <SeasonalRisk />
          </section>
        )}

        {activeNav === "Damage Analysis" && (
          <section className="page-body">
            <section className="page-heading">
              <div>
                <div className="eyebrow">
                  <Compass size={14} />
                  VERIFIED DAMAGE & SCENARIO ESTIMATES
                </div>
                <h1>Historical damage and potential consequences</h1>
                <p>
                  Filter sourced damage records, then explore clearly labeled
                  scenario estimates based on intensity and location.
                </p>
              </div>
            </section>
            <DamageAnalytics />
            <ImpactSeverity />
          </section>
        )}

        {activeNav === "Death & Human Impact" && (
          <section className="page-body">
            <section className="page-heading">
              <div>
                <div className="eyebrow">
                  <Users size={14} />
                  VERIFIED HUMAN IMPACT
                </div>
                <h1>People, deaths, and exposure</h1>
                <p>Only sourced figures. Blanks mean not verified, not zero.</p>
              </div>
            </section>
            <HumanImpact />
          </section>
        )}

        {activeNav === "Disaster Preparedness & Help" && (
          <section className="page-body">
            <section className="page-heading">
              <div>
                <div className="eyebrow">
                  <ShieldCheck size={14} />
                  PREPAREDNESS
                </div>
                <h1>Watch, Alert, Red Alert actions</h1>
                <p>Use IMD and district orders first. This is planning support.</p>
              </div>
            </section>
            <Preparedness />
            <UpcomingAlerts />
          </section>
        )}

        {activeNav === "Cyclone Risk Map" && (
          <section className="page-body">
            <section className="page-heading">
              <div>
                <div className="eyebrow">
                  <Map size={14} />
                  RISK MAP
                </div>
                <h1>Tracks and state alert markers</h1>
                <p>Seasonal risk centroids plus illustrative historical tracks.</p>
              </div>
            </section>
            <article className="panel map-panel">
              <CycloneMap />
            </article>
            <UpcomingAlerts />
          </section>
        )}

        {activeNav === "Overview" && (
          <>
            <section className="page-heading">
              <div>
                <div className="eyebrow">
                  <Compass size={14} />
                  DISASTER INTELLIGENCE PLATFORM
                </div>
                <h1>Cyclone Command Center</h1>
                <p>
                  Seasonal risk, impact severity, verified damage, and month-ahead
                  state alerts for India.
                </p>
              </div>
              <button
                className="date-button"
                type="button"
                onClick={() => setActiveNav("Cyclone Risk Map")}
              >
                <Globe2 size={17} />
                Open risk map
              </button>
            </section>

            <section className="notice">
              <div className="notice-icon">
                <ShieldCheck size={19} />
              </div>
              <div>
                <strong>Evidence-first intelligence</strong>
                <p>
                  Seasonal risk, impact estimates, and month-ahead alerts are live
                  from the historical sample. This is not an official warning
                  service.
                </p>
              </div>
            </section>

            <section className="stats-grid">
              {stats.map(({ label, value, note, icon: Icon, color }) => (
                <article className="stat-card" key={label}>
                  <div className="stat-top">
                    <span>{label}</span>
                    <div className={`stat-icon ${color}`}>
                      <Icon size={19} />
                    </div>
                  </div>
                  <h2>{value}</h2>
                  <p>{note}</p>
                </article>
              ))}
            </section>

            <section className="content-grid">
              <article className="panel map-panel">
                <div className="panel-heading">
                  <div>
                    <div className="panel-kicker">GEOSPATIAL INTELLIGENCE</div>
                    <h2>Regional Risk Overview</h2>
                  </div>
                  <span className="tag">INTERACTIVE MAP</span>
                </div>
                <div className="map-container">
                  <CycloneMap />
                </div>
              </article>

              <article className="panel activity-panel">
                <div className="panel-heading">
                  <div>
                    <div className="panel-kicker">DATA READINESS</div>
                    <h2>Project Status</h2>
                  </div>
                  <Activity size={19} className="muted-icon" />
                </div>
                <div className="readiness-score">
                  <div className="readiness-ring">
                    <span>04</span>
                  </div>
                  <div>
                    <strong>Core models online</strong>
                    <p>Alerts + impact + seasonal risk</p>
                  </div>
                </div>
                <div className="checklist">
                  <div className="check-row completed">
                    <span className="check-mark">✓</span>
                    <div>
                      <strong>Dashboard foundation</strong>
                      <p>React and TypeScript</p>
                    </div>
                    <span className="check-status">READY</span>
                  </div>
                  <div className="check-row completed">
                    <span className="check-mark">✓</span>
                    <div>
                      <strong>Seasonal risk model</strong>
                      <p>Month × state red zones</p>
                    </div>
                    <span className="check-status">READY</span>
                  </div>
                  <div className="check-row completed">
                    <span className="check-mark">✓</span>
                    <div>
                      <strong>Impact severity model</strong>
                      <p>Deaths, people, economic class</p>
                    </div>
                    <span className="check-status">READY</span>
                  </div>
                  <div className="check-row completed">
                    <span className="check-mark">✓</span>
                    <div>
                      <strong>Upcoming alert scoring</strong>
                      <p>Current month state readiness</p>
                    </div>
                    <span className="check-status">READY</span>
                  </div>
                </div>
              </article>
            </section>

            <section className="bottom-grid">
              <article className="panel insight-panel">
                <div className="panel-heading">
                  <div>
                    <div className="panel-kicker">HISTORICAL ANALYSIS</div>
                    <h2>Top risk states</h2>
                  </div>
                  <BarChart3 size={19} className="muted-icon" />
                </div>
                <div className="top-state-list">
                  {(overview?.top_risk_states ?? []).slice(0, 6).map((row) => (
                    <div className="top-state-row" key={row.state}>
                      <div>
                        <strong>{row.state}</strong>
                        <p>{row.event_count} historical exposures</p>
                      </div>
                      <span className={`risk-pill ${row.risk_level.toLowerCase()}`}>
                        {row.risk_level}
                      </span>
                      <em>{row.risk_score}</em>
                    </div>
                  ))}
                </div>
              </article>

              <article className="panel sources-panel">
                <div className="panel-heading">
                  <div>
                    <div className="panel-kicker">DAMAGE SNAPSHOT</div>
                    <h2>Verified totals</h2>
                  </div>
                </div>
                <div className="source-row">
                  <div className="source-logo imd">D</div>
                  <div>
                    <strong>
                      {overview?.total_deaths_reported?.toLocaleString() ?? "—"} deaths
                    </strong>
                    <p>
                      Median modern event: {overview?.median_modern_deaths ?? "—"}{" "}
                      fatalities
                    </p>
                  </div>
                </div>
                <div className="source-row">
                  <div className="source-logo data">$</div>
                  <div>
                    <strong>
                      {overview?.verified_economic_usd_million ?? "—"} USD mn
                    </strong>
                    <p>Only events with sourced economic figures</p>
                  </div>
                </div>
                <button
                  className="date-button"
                  type="button"
                  onClick={() => setActiveNav("Damage Analysis")}
                >
                  Open damage estimator
                </button>
              </article>
            </section>
          </>
        )}

        </Suspense>

        <footer className="page-footer">
          <span>
            CYCLONE IMPACT INTELLIGENCE
            <span className="footer-divider"> / </span>
            v1.0
          </span>
          <span>
            <span className="live-indicator" />
            Built for evidence-led preparedness
          </span>
        </footer>
      </main>
    </div>
  );
}

export default App;

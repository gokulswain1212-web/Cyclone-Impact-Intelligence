const API_BASE = import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000";

export type RiskLevel = "Red" | "Orange" | "Yellow" | "Green";

export interface SeasonStateRisk {
  season: string;
  state: string;
  event_count: number;
  risk_score: number;
  risk_level: RiskLevel;
  active_months: string[];
  cyclones: string[];
}

export interface MonthStateRisk {
  month: number;
  month_name: string;
  season: string;
  state: string;
  event_count: number;
  risk_score: number;
  risk_level: RiskLevel;
  cyclones: string[];
}

export interface MonthTotal {
  month: number;
  month_name: string;
  season: string;
  event_count: number;
  risk_score: number;
  states: string[];
}

export interface StateTotal {
  state: string;
  event_count: number;
  risk_score: number;
  risk_level: RiskLevel;
  cyclones: string[];
}

export interface SeasonalRiskResponse {
  status: string;
  disclaimer?: string;
  event_count: number;
  events_with_landfall_date: number;
  exposure_rows: number;
  dated_exposure_rows: number;
  matrix: MonthStateRisk[];
  by_season: SeasonStateRisk[];
  peak_months: MonthTotal[];
  month_totals: MonthTotal[];
  state_totals: StateTotal[];
  top_red_zones: SeasonStateRisk[];
  orange_zones: SeasonStateRisk[];
  season_order: string[];
}

export interface OverviewResponse {
  historical_cyclones: number | null;
  high_risk_regions: number | null;
  people_affected: number | null;
  total_deaths_reported?: number | null;
  median_modern_deaths?: number | null;
  verified_economic_usd_million?: number | null;
  current_season?: string;
  current_month?: string;
  priority_alert_states?: string[];
  data_status: string;
  peak_months?: MonthTotal[];
  top_risk_states?: StateTotal[];
  note?: string;
}

export interface ImpactHistoricalRow {
  cyclone_name: string;
  year: number;
  state: string;
  season: string;
  imd_intensity_category: string;
  max_wind_speed_kmh: number | null;
  deaths_reported: number;
  predicted_deaths: number;
  actual_severity: string;
  predicted_severity: string;
  severity_match: boolean;
  adjacent_match?: boolean;
  economic_class?: string;
  estimated_people_million?: number;
}

export interface ImpactSeverityResponse {
  status: string;
  trained_rows: number;
  mae_deaths: number;
  mae_deaths_excluding_super_cyclone: number;
  mae_deaths_capped?: number;
  severity_class_accuracy: number;
  adjacent_class_accuracy?: number;
  disclaimer?: string;
  historical: ImpactHistoricalRow[];
}

export interface ImpactPredictResponse {
  predicted_deaths: number;
  severity_class: string;
  economic_class?: string;
  estimated_people_million?: number;
  interpretation: string;
  disclaimer?: string;
  input: {
    imd_intensity_category: string;
    state: string;
    max_wind_speed_kmh: number | null;
    month: number | null;
    month_name: string | null;
    season: string;
  };
}

export interface EventImpactRow {
  cyclone_name: string;
  year: number | null;
  state: string | null;
  affected_states: string[];
  imd_intensity_category: string | null;
  deaths_reported: number | null;
  people_affected_million: number | null;
  people_exposed_million: number | null;
  economic_damage_usd_million: number | null;
  source_url?: string | null;
  data_quality_notes?: string | null;
  deaths_per_million_affected: number | null;
}

export interface StateDamageRow {
  cyclone_name: string;
  year: number | null;
  state_or_ut: string;
  source_url?: string | null;
  source_notes?: string | null;
  data_status?: string | null;
  deaths: number | null;
  missing_persons?: number | null;
  injured_persons?: number | null;
  people_affected: number | null;
  houses_damaged_total: number | null;
  crop_area_affected_ha: number | null;
  cattle_lost: number | null;
  economic_loss_inr_crore: number | null;
}

export interface AnalyticsResponse {
  status: string;
  event_count: number;
  events_with_deaths: number;
  total_deaths_reported: number | null;
  total_deaths_excluding_1999: number | null;
  median_modern_deaths: number | null;
  verified_economic_usd_million: number | null;
  verified_people_exposed_million: number | null;
  houses_damaged_total: number | null;
  crop_area_affected_ha: number | null;
  events: EventImpactRow[];
  state_damage: StateDamageRow[];
  note?: string;
}

export interface AlertRow {
  state: string;
  month: number;
  month_name: string;
  season: string;
  alert_level: string;
  month_event_count: number;
  month_risk_score: number;
  season_risk_score: number;
  season_risk_level: RiskLevel;
  historical_cyclones: string[];
  severity_if_vscs: string | null;
  predicted_deaths_if_landfall: number | null;
  economic_class_if_landfall: string | null;
}

export interface AlertsResponse {
  status: string;
  as_of: string;
  month: number;
  month_name: string;
  season: string;
  scenario_intensity: string;
  alerts: AlertRow[];
  priority_states: string[];
  disclaimer?: string;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`);
  if (!response.ok) {
    throw new Error(`API ${path} failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export function fetchSeasonalRisk(season?: string): Promise<SeasonalRiskResponse> {
  const query = season ? `?season=${encodeURIComponent(season)}` : "";
  return getJson<SeasonalRiskResponse>(`/api/v1/seasonal-risk${query}`);
}

export function fetchOverview(): Promise<OverviewResponse> {
  return getJson<OverviewResponse>("/api/v1/overview");
}

export function fetchImpactSeverity(): Promise<ImpactSeverityResponse> {
  return getJson<ImpactSeverityResponse>("/api/v1/impact-severity");
}

export function fetchAnalytics(): Promise<AnalyticsResponse> {
  return getJson<AnalyticsResponse>("/api/v1/analytics");
}

export function fetchAlerts(month?: number): Promise<AlertsResponse> {
  const query = month ? `?month=${month}` : "";
  return getJson<AlertsResponse>(`/api/v1/alerts${query}`);
}

export async function predictImpactSeverity(payload: {
  imd_intensity_category: string;
  state: string;
  max_wind_speed_kmh?: number | null;
  month?: number | null;
}): Promise<ImpactPredictResponse> {
  const response = await fetch(`${API_BASE}/api/v1/impact-severity/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`Predict failed (${response.status})`);
  }
  return response.json() as Promise<ImpactPredictResponse>;
}

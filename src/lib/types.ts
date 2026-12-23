export type Severity = "Critical" | "High" | "Medium" | "Low";
export type IncidentStatus = "Unresolved" | "Dispatched" | "In Progress" | "Resolved";
export type TeamAvailability = "Available" | "Busy" | "Offline";
export type ResponseStatus = "Dispatched" | "En Route" | "On-Scene" | "Resolved";

export interface Incident {
  incident_id: string;
  incident_type: string;
  location: string;
  date: string;
  time: string;
  severity: Severity;
  status: IncidentStatus;
  description: string;
  resolution_time: number | null;
  assigned_team: string | null;
}

export interface Assignment {
  assignment_id: string;
  incident_id: string;
  team_id: string;
  dispatched_at: string;
  response_status: ResponseStatus;
  resolution_time: number | null;
  resolved_at: string | null;
  notes: string;
  incident_type?: string | null;
  location?: string | null;
  severity?: Severity | null;
  team_name?: string | null;
}

export interface ResponseTeam {
  team_id: string;
  name: string;
  specialization: string;
  availability: TeamAvailability;
  base_location: string;
  active_assignment?: Assignment | null;
  total_assignments?: number;
}

export interface AvailabilityCheck {
  team_id: string;
  name: string;
  availability: TeamAvailability;
  can_dispatch: boolean;
  reason: string;
  active_assignment: string | null;
  checked_at: string;
}

export interface AnalyticsSummary {
  total_incidents: number;
  resolved_incidents: number;
  unresolved_incidents: number;
  resolution_percentage: number;
  top_incident_types: { type: string; count: number }[];
  incident_type_counts: Record<string, number>;
  area_frequency: { area: string; count: number; percentage: number }[];
  hotspot_area: { area: string; count: number } | null;
  response_time: {
    count: number;
    mean: number;
    min: number;
    max: number;
    std: number;
    median: number;
    total: number;
  };
  fastest_slowest: {
    fastest: { id: string; minutes: number } | null;
    slowest: { id: string; minutes: number } | null;
  };
  most_active_team: { team_id: string; name: string; assignments: number } | null;
  severity_breakdown: Record<Severity, number>;
  open_severity_breakdown: Record<Severity, number>;
  status_breakdown: Record<string, number>;
  teams_total: number;
  teams_available: number;
  active_assignments: number;
  total_assignments: number;
}

export interface SystemMeta {
  severity_levels: Severity[];
  incident_statuses: IncidentStatus[];
  response_statuses: ResponseStatus[];
  team_availability: TeamAvailability[];
  incident_types: string[];
  specializations: string[];
  areas: string[];
  area_coordinates: Record<string, [number, number]>;
  next_incident_id: string;
  next_team_id: string;
  data_dir: string;
}

export interface AreaReportRow {
  area: string;
  total: number;
  resolved: number;
  unresolved: number;
  severity: Record<Severity, number>;
  most_common_type: string | null;
  avg_resolution_time: number;
  resolution_percentage: number;
  incident_ids: string[];
}

export interface TeamPerformanceRow {
  team_id: string;
  name: string;
  specialization: string;
  availability: TeamAvailability;
  dispatches: number;
  resolved: number;
  active: number;
  resolution_percentage: number;
  avg_resolution_time: number;
  fastest_resolution: number;
  slowest_resolution: number;
  total_minutes: number;
}

export interface PerformanceReport {
  generated_at?: string;
  overall: {
    total_incidents: number;
    resolved_incidents: number;
    resolution_percentage: number;
    total_dispatches: number;
    response_time: AnalyticsSummary["response_time"];
    most_active_team: AnalyticsSummary["most_active_team"];
  };
  teams: TeamPerformanceRow[];
  severity_response: { severity: Severity; count: number; avg_resolution_time: number }[];
  chart?: string;
}

export interface DataStatus {
  data_dir: string;
  counts: { incidents: number; teams: number; assignments: number };
  files: Record<string, { exists: boolean; bytes: number; modified: string | null }>;
}

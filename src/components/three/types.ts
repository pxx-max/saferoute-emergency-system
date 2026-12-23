import type { AnalyticsSummary } from "@/lib/types";

export type HotspotId = "beacon" | "ring" | "core";

export interface HotspotConfig {
  id: HotspotId;
  label: string;
  tag: string;
  accentHex: string;
  /** 3D world-space anchor [x, y, z] */
  position: [number, number, number];
  /** Smooth inspection camera position [x, y, z] when clicked */
  cameraPosition: [number, number, number];
  /** Smooth inspection camera lookAt target [x, y, z] when clicked */
  cameraTarget: [number, number, number];
}

export const HOTSPOT_CONFIGS: HotspotConfig[] = [
  {
    id: "beacon",
    label: "Critical Incident Beacon",
    tag: "HOTSPOT 01 · SEVERITY TRIAGE",
    accentHex: "#EF4444",
    position: [-1.8, 1.95, 1.2],
    cameraPosition: [-3.8, 3.1, 4.4],
    cameraTarget: [-1.4, 1.2, 0.8],
  },
  {
    id: "ring",
    label: "Response Unit Ring",
    tag: "HOTSPOT 02 · FLEET AVAILABILITY",
    accentHex: "#06B6D4",
    position: [2.35, 1.05, -0.6],
    cameraPosition: [4.6, 2.5, 2.9],
    cameraTarget: [1.3, 0.85, -0.3],
  },
  {
    id: "core",
    label: "Analytics Telemetry Core",
    tag: "HOTSPOT 03 · NUMPY TELEMETRY",
    accentHex: "#F59E0B",
    position: [0.0, 1.65, 0.0],
    cameraPosition: [2.5, 2.4, 3.4],
    cameraTarget: [0.0, 1.0, 0.0],
  },
];

export const FALLBACK_ANALYTICS: AnalyticsSummary = {
  total_incidents: 18,
  resolved_incidents: 11,
  unresolved_incidents: 7,
  resolution_percentage: 61.11,
  top_incident_types: [
    { type: "Traffic Accident", count: 5 },
    { type: "Medical", count: 4 },
    { type: "Fire", count: 3 },
  ],
  incident_type_counts: {
    "Traffic Accident": 5,
    Medical: 4,
    Fire: 3,
    Flood: 2,
    "Gas Leak": 2,
    "Power Outage": 2,
  },
  area_frequency: [
    { area: "Electronic City", count: 4, percentage: 22.22 },
    { area: "Hebbal", count: 3, percentage: 16.67 },
    { area: "Indiranagar", count: 3, percentage: 16.67 },
    { area: "Koramangala", count: 3, percentage: 16.67 },
    { area: "Whitefield", count: 3, percentage: 16.67 },
    { area: "MG Road", count: 2, percentage: 11.11 },
  ],
  hotspot_area: { area: "Electronic City", count: 4 },
  response_time: {
    count: 11,
    mean: 44.27,
    min: 15,
    max: 120,
    std: 32.09,
    median: 30,
    total: 487,
  },
  fastest_slowest: {
    fastest: { id: "INC-011", minutes: 15 },
    slowest: { id: "INC-008", minutes: 120 },
  },
  most_active_team: {
    team_id: "TEAM-03",
    name: "Metro Traffic Response Squad",
    assignments: 4,
  },
  severity_breakdown: { Critical: 5, High: 6, Medium: 4, Low: 3 },
  open_severity_breakdown: { Critical: 2, High: 2, Medium: 1, Low: 2 },
  status_breakdown: { Resolved: 11, Unresolved: 5, Dispatched: 1, "In Progress": 1 },
  teams_total: 6,
  teams_available: 3,
  active_assignments: 2,
  total_assignments: 13,
};

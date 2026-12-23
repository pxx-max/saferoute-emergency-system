import type { IncidentStatus, ResponseStatus, Severity, TeamAvailability } from "./types";

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.detail) {
        detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const SEVERITY_STYLES: Record<
  Severity,
  { badge: string; bar: string; dot: string; border: string; text: string }
> = {
  Critical: {
    badge: "bg-red-500/15 text-red-400 border border-red-500/40",
    bar: "bg-red-500",
    dot: "bg-red-500",
    border: "border-red-500/40",
    text: "text-red-400",
  },
  High: {
    badge: "bg-orange-500/15 text-orange-400 border border-orange-500/40",
    bar: "bg-orange-500",
    dot: "bg-orange-500",
    border: "border-orange-500/40",
    text: "text-orange-400",
  },
  Medium: {
    badge: "bg-amber-500/15 text-amber-300 border border-amber-500/40",
    bar: "bg-amber-500",
    dot: "bg-amber-400",
    border: "border-amber-500/40",
    text: "text-amber-300",
  },
  Low: {
    badge: "bg-emerald-500/15 text-emerald-400 border border-emerald-500/40",
    bar: "bg-emerald-500",
    dot: "bg-emerald-400",
    border: "border-emerald-500/40",
    text: "text-emerald-400",
  },
};

export const STATUS_STYLES: Record<IncidentStatus, string> = {
  Unresolved: "bg-rose-500/15 text-rose-300 border border-rose-500/35",
  Dispatched: "bg-sky-500/15 text-sky-300 border border-sky-500/35",
  "In Progress": "bg-amber-500/15 text-amber-300 border border-amber-500/35",
  Resolved: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35",
};

export const AVAILABILITY_STYLES: Record<TeamAvailability, string> = {
  Available: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40",
  Busy: "bg-amber-500/15 text-amber-300 border border-amber-500/40",
  Offline: "bg-slate-600/25 text-slate-400 border border-slate-600/50",
};

export const RESPONSE_STEPS: ResponseStatus[] = ["Dispatched", "En Route", "On-Scene", "Resolved"];

export const INCIDENT_ID_RE = /^INC-\d{3,}$/i;
export const TEAM_ID_RE = /^TEAM-\d{2,}$/i;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

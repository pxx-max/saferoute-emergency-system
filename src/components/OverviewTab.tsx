"use client";

import React from "react";
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  Radio,
  ShieldAlert,
  Siren,
} from "lucide-react";
import { SEVERITY_STYLES, STATUS_STYLES } from "@/lib/api";
import type { AnalyticsSummary, Incident, Severity } from "@/lib/types";

interface OverviewTabProps {
  analytics: AnalyticsSummary;
  unresolvedIncidents: Incident[];
  onNavigateTab: (tab: "incidents" | "teams" | "analytics" | "reports", severityFilter?: Severity | "All") => void;
  onQuickDispatch: (incident: Incident) => void;
}

const SEVERITIES: Severity[] = ["Critical", "High", "Medium", "Low"];

export default function OverviewTab({
  analytics,
  unresolvedIncidents,
  onNavigateTab,
  onQuickDispatch,
}: OverviewTabProps) {
  const total = analytics.total_incidents || 1;
  const topMax = Math.max(...analytics.top_incident_types.map((t) => t.count), 1);

  return (
    <div className="space-y-6">
      {/* Live KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-cmd-border bg-cmd-card/90 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Incidents</span>
            <Activity className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">{analytics.total_incidents}</div>
          <div className="mt-1 text-xs text-slate-400">
            <span className="text-emerald-400">{analytics.resolved_incidents} resolved</span> ·{" "}
            <span className="text-rose-400">{analytics.unresolved_incidents} open</span>
          </div>
        </div>

        <div className="rounded-xl border border-red-500/30 bg-cmd-card/90 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Unresolved Queue</span>
            <AlertTriangle className="h-4 w-4 text-red-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-red-400">{analytics.unresolved_incidents}</div>
          <div className="mt-1 text-xs text-slate-400">
            {analytics.open_severity_breakdown.Critical || 0} Critical · {analytics.open_severity_breakdown.High || 0}{" "}
            High
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-cmd-card/90 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Resolution Rate</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-emerald-400">
            {analytics.resolution_percentage.toFixed(1)}%
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${Math.min(100, analytics.resolution_percentage)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-cmd-border bg-cmd-card/90 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Avg Response Time</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-amber-300">
            {analytics.response_time.mean}
            <span className="ml-1 text-sm font-normal text-slate-400">min</span>
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            min {analytics.response_time.min}m · max {analytics.response_time.max}m · σ {analytics.response_time.std}m
          </div>
        </div>

        <div className="rounded-xl border border-sky-500/30 bg-cmd-card/90 p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Most Active Team</span>
            <Award className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 truncate font-mono text-xl font-bold text-sky-300">
            {analytics.most_active_team ? analytics.most_active_team.team_id : "—"}
          </div>
          <div className="mt-1 truncate text-xs text-slate-300">
            {analytics.most_active_team
              ? `${analytics.most_active_team.name} (${analytics.most_active_team.assignments} dispatches)`
              : "No assignments recorded"}
          </div>
        </div>
      </div>

      {/* Severity Breakdown Bar */}
      <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-200">
              <ShieldAlert className="h-4 w-4 text-sky-400" />
              Severity Distribution &amp; Tactical Categorization
            </h2>
            <p className="text-xs text-slate-400">
              Click any severity tier to filter the Incidents Command Table directly.
            </p>
          </div>
          <span className="rounded-md border border-cmd-border bg-cmd-card px-2.5 py-1 font-mono text-xs text-slate-300">
            {analytics.teams_available}/{analytics.teams_total} Teams Available · {analytics.active_assignments} Active
            Dispatches
          </span>
        </div>

        {/* Stacked proportional bar */}
        <div className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-800/90">
          {SEVERITIES.map((sev) => {
            const count = analytics.severity_breakdown[sev] || 0;
            const pct = (count / total) * 100;
            if (count === 0) return null;
            return (
              <div
                key={sev}
                title={`${sev}: ${count} (${pct.toFixed(1)}%)`}
                className={`${SEVERITY_STYLES[sev].bar} transition-all`}
                style={{ width: `${pct}%` }}
              />
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SEVERITIES.map((sev) => {
            const count = analytics.severity_breakdown[sev] || 0;
            const openCount = analytics.open_severity_breakdown[sev] || 0;
            const pct = analytics.total_incidents ? ((count / analytics.total_incidents) * 100).toFixed(1) : "0.0";
            return (
              <button
                key={sev}
                type="button"
                onClick={() => onNavigateTab("incidents", sev)}
                className={`group rounded-lg border ${SEVERITY_STYLES[sev].border} bg-cmd-card/80 p-3 text-left transition hover:bg-cmd-elevated`}
              >
                <div className="flex items-center justify-between">
                  <span className={`rounded px-2 py-0.5 text-xs font-semibold ${SEVERITY_STYLES[sev].badge}`}>
                    {sev}
                  </span>
                  <span className="font-mono text-xs text-slate-400">{pct}%</span>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-2xl font-bold text-white">{count}</span>
                  <span className="text-xs text-slate-400">{openCount} unresolved</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Top 3 Incident Types + Hotspot Areas + Priority Unresolved Feed */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          {/* Top 3 Most Frequent Incident Types */}
          <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-200">
                <Flame className="h-4 w-4 text-orange-400" />
                Top 3 Incident Types
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab("analytics")}
                className="text-xs text-sky-400 hover:text-sky-300"
              >
                View Charts →
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {analytics.top_incident_types.map((item, idx) => {
                const widthPct = (item.count / topMax) * 100;
                const rankColors = ["bg-red-500", "bg-orange-500", "bg-amber-500"];
                return (
                  <div key={item.type} className="rounded-lg border border-cmd-border bg-cmd-card/75 p-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-100">
                        <span className="mr-2 font-mono text-xs text-sky-400">#{idx + 1}</span>
                        {item.type}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-300">{item.count} reports</span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${rankColors[idx] || "bg-sky-500"}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Hotspot Areas Summary */}
          <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-200">
                <MapPin className="h-4 w-4 text-sky-400" />
                Bengaluru Hotspot Zones
              </h3>
              {analytics.hotspot_area && (
                <span className="rounded bg-red-500/15 px-2 py-0.5 font-mono text-xs text-red-300">
                  Peak: {analytics.hotspot_area.area} ({analytics.hotspot_area.count})
                </span>
              )}
            </div>
            <div className="mt-3 divide-y divide-cmd-border/70">
              {analytics.area_frequency.slice(0, 5).map((row) => (
                <div key={row.area} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-slate-200">{row.area}</span>
                  <div className="flex items-center gap-3 font-mono text-xs">
                    <span className="text-slate-400">{row.percentage}%</span>
                    <span className="rounded bg-cmd-card px-2 py-0.5 text-sky-300">{row.count}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Live Priority Unresolved Stream */}
        <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-200">
                <Radio className="h-4 w-4 animate-pulse text-red-400" />
                Priority Unresolved Stream
              </h3>
              <p className="text-xs text-slate-400">
                Streamed lazily via Python generator (<code className="text-sky-300">stream_unresolved_incidents</code>)
                ordered by severity rank.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("incidents")}
              className="rounded-lg border border-cmd-border bg-cmd-card px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-cmd-elevated"
            >
              Open Full Incident Grid
            </button>
          </div>

          <div className="mt-4 space-y-2.5">
            {unresolvedIncidents.length === 0 ? (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-6 text-center text-sm text-emerald-300">
                All reported emergencies are resolved. Standing by.
              </div>
            ) : (
              unresolvedIncidents.slice(0, 6).map((inc) => (
                <div
                  key={inc.incident_id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-cmd-border bg-cmd-card/85 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-sky-300">{inc.incident_id}</span>
                      <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${SEVERITY_STYLES[inc.severity].badge}`}>
                        {inc.severity}
                      </span>
                      <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLES[inc.status]}`}>
                        {inc.status}
                      </span>
                      <span className="text-sm font-semibold text-white">{inc.incident_type}</span>
                      <span className="text-xs text-slate-400">@ {inc.location}</span>
                    </div>
                    <p className="line-clamp-1 text-xs text-slate-400">{inc.description || "No description provided."}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {inc.assigned_team ? (
                      <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-mono text-xs text-sky-300">
                        {inc.assigned_team}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onQuickDispatch(inc)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                      >
                        <Siren className="h-3.5 w-3.5" />
                        Dispatch Team
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

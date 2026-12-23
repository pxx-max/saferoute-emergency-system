"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Lock,
  Radio,
  ShieldCheck,
  X,
} from "lucide-react";
import type { AnalyticsSummary, Severity } from "@/lib/types";
import { HOTSPOT_CONFIGS, type HotspotId } from "./types";

interface InspectorDrawerProps {
  activeHotspot: HotspotId | null;
  analytics: AnalyticsSummary;
  onSelectHotspot: (id: HotspotId) => void;
  onClose: () => void;
}

const SEVERITIES: Severity[] = ["Critical", "High", "Medium", "Low"];
const SEV_BAR: Record<Severity, string> = {
  Critical: "bg-red-500",
  High: "bg-orange-500",
  Medium: "bg-amber-500",
  Low: "bg-emerald-500",
};

export default function InspectorDrawer({
  activeHotspot,
  analytics,
  onSelectHotspot,
  onClose,
}: InspectorDrawerProps) {
  if (!activeHotspot) return null;

  const config = HOTSPOT_CONFIGS.find((h) => h.id === activeHotspot)!;
  const totalIncidents = Math.max(analytics.total_incidents, 1);
  const busyTeams = Math.max(0, analytics.teams_total - analytics.teams_available);

  return (
    <aside
      aria-label="3D Hotspot Telemetry Inspector"
      className="fixed right-4 top-20 z-40 w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-white/15 bg-[#0B0D10]/90 p-5 text-gray-100 shadow-2xl backdrop-blur-md"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
        <div>
          <div
            className="font-mono text-[11px] font-bold uppercase tracking-widest"
            style={{ color: config.accentHex }}
          >
            {config.tag}
          </div>
          <h3 className="mt-0.5 text-lg font-bold text-white">{config.label}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close hotspot inspector and return camera"
          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-gray-300 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Quick Switcher Pills across all 3 Hotspots */}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {HOTSPOT_CONFIGS.map((hs, idx) => {
          const isCurrent = hs.id === activeHotspot;
          return (
            <button
              key={hs.id}
              type="button"
              onClick={() => onSelectHotspot(hs.id)}
              className={`rounded-lg border px-2 py-1.5 font-mono text-[10px] font-semibold transition ${
                isCurrent
                  ? "border-amber-400/70 bg-white/10 text-white"
                  : "border-white/10 bg-white/[0.03] text-gray-400 hover:text-gray-200"
              }`}
            >
              0{idx + 1} · {hs.id.toUpperCase()}
            </button>
          );
        })}
      </div>

      {/* Hotspot 1: Critical Incident Beacon (Red) */}
      {activeHotspot === "beacon" && (
        <div className="mt-4 space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-red-500/35 bg-red-500/10 p-3.5">
            <div>
              <div className="text-xs uppercase tracking-wider text-red-200">Live Unresolved Queue</div>
              <div className="mt-0.5 font-mono text-3xl font-bold text-red-400">
                {analytics.unresolved_incidents}
                <span className="ml-2 text-xs font-normal text-gray-300">
                  of {analytics.total_incidents} total incidents
                </span>
              </div>
            </div>
            <AlertTriangle className="h-7 w-7 text-red-400" />
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-300">
              Severity Breakdown (Live `/api/analytics`)
            </div>
            {SEVERITIES.map((sev) => {
              const count = analytics.severity_breakdown[sev] ?? 0;
              const openCount = analytics.open_severity_breakdown[sev] ?? 0;
              const pct = Math.round((count / totalIncidents) * 100);
              return (
                <div key={sev} className="space-y-1">
                  <div className="flex justify-between font-mono text-xs">
                    <span className="text-gray-200">{sev}</span>
                    <span className="text-gray-400">
                      {count} total · <span className="text-red-300">{openCount} open</span> ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div className={`h-full rounded-full ${SEV_BAR[sev]}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <Link
            href="/dashboard?tab=incidents"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-500 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-red-400"
          >
            Triage Unresolved Incidents in Command Center
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {/* Hotspot 2: Response Unit Ring (Cyan) */}
      {activeHotspot === "ring" && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-3">
              <div className="text-[11px] uppercase text-cyan-200">Available Teams</div>
              <div className="mt-1 font-mono text-2xl font-bold text-cyan-300">
                {analytics.teams_available}
                <span className="text-sm text-gray-400"> / {analytics.teams_total}</span>
              </div>
            </div>
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
              <div className="text-[11px] uppercase text-amber-200">Busy / Offline</div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-300">
                {busyTeams}
                <span className="ml-1 text-xs font-normal text-gray-300">
                  ({analytics.active_assignments} active)
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 text-xs leading-relaxed text-gray-200">
            <div className="flex items-center gap-2 font-semibold text-cyan-300">
              <Lock className="h-4 w-4 shrink-0" />
              Unavailable-Team Prevention Guard
            </div>
            <p className="mt-1 text-gray-300">
              Enforced at two layers: Python&apos;s <code className="text-amber-300">@require_available_team</code>{" "}
              decorator rejects <code className="text-gray-200">Busy</code> or{" "}
              <code className="text-gray-200">Offline</code> dispatches with <strong className="text-white">HTTP 400</strong>,
              while the Dispatch UI locks unavailable units until resolution frees them back to{" "}
              <span className="text-emerald-400">Available</span>.
            </p>
          </div>

          {analytics.most_active_team && (
            <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 text-gray-300">
                <ShieldCheck className="h-4 w-4 text-cyan-400" />
                Most Active Unit:
              </span>
              <span className="font-mono font-semibold text-white">
                {analytics.most_active_team.team_id} ({analytics.most_active_team.assignments} dispatches)
              </span>
            </div>
          )}

          <Link
            href="/dashboard?tab=teams"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400"
          >
            Open Team Dispatch &amp; Availability Console
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {/* Hotspot 3: Analytics Telemetry Core (Amber) */}
      {activeHotspot === "core" && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
              <div className="text-[11px] uppercase text-amber-200">Avg Response Time</div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-300">
                {analytics.response_time.mean}m
              </div>
              <div className="font-mono text-[10px] text-gray-400">
                min {analytics.response_time.min}m · max {analytics.response_time.max}m
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3">
              <div className="text-[11px] uppercase text-emerald-200">Resolution Rate</div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-300">
                {analytics.resolution_percentage}%
              </div>
              <div className="font-mono text-[10px] text-gray-400">
                {analytics.resolved_incidents}/{analytics.total_incidents} resolved
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-gray-300">
              <span className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-amber-400" />
                Top 3 Incident Types
              </span>
              <span className="font-mono text-[10px] text-gray-400">NumPy + reduce()</span>
            </div>
            {analytics.top_incident_types.map((item, idx) => (
              <div
                key={item.type}
                className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs"
              >
                <span className="font-medium text-white">
                  <span className="mr-2 font-mono text-amber-400">#{idx + 1}</span>
                  {item.type}
                </span>
                <span className="font-mono text-gray-300">{item.count} reports</span>
              </div>
            ))}
          </div>

          <Link
            href="/dashboard?tab=analytics"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
          >
            Inspect Full Analytics &amp; Reports
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 font-mono text-[10px] text-gray-400">
        <span className="flex items-center gap-1.5">
          <Radio className="h-3 w-3 text-emerald-400" />
          LIVE TELEMETRY SYNCED
        </span>
        <button type="button" onClick={onClose} className="text-amber-300 hover:underline">
          Release Camera
        </button>
      </div>
    </aside>
  );
}

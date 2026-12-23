"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Download, Flame, Gauge, MapPin, RefreshCw, Trophy } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { AnalyticsSummary } from "@/lib/types";

interface AnalyticsTabProps {
  analytics: AnalyticsSummary;
}

interface ChartsResponse {
  format: string;
  generated_at: string;
  charts: Record<string, string>;
}

const CHART_META: { key: string; title: string; subtitle: string }[] = [
  {
    key: "top_types",
    title: "Top Reported Incident Types",
    subtitle: "Matplotlib horizontal bar chart highlighting the Top 3 categories",
  },
  {
    key: "area_frequency",
    title: "Bengaluru Area Incident Frequency",
    subtitle: "Hotspot zones ranked with share percentages (zip + reduce)",
  },
  {
    key: "response_time",
    title: "Resolution Time Distribution",
    subtitle: "Histogram with NumPy mean and median vertical markers",
  },
  {
    key: "team_performance",
    title: "Team Dispatches vs. Avg Resolution Time",
    subtitle: "Dual-axis Matplotlib performance chart across response units",
  },
  {
    key: "severity",
    title: "Severity Tier Breakdown",
    subtitle: "Critical / High / Medium / Low distribution",
  },
];

export default function AnalyticsTab({ analytics }: AnalyticsTabProps) {
  const [charts, setCharts] = useState<Record<string, string> | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string>("");
  const [loadingCharts, setLoadingCharts] = useState(true);
  const [chartError, setChartError] = useState<string | null>(null);

  const loadCharts = useCallback(async () => {
    setLoadingCharts(true);
    setChartError(null);
    try {
      const res = await apiFetch<ChartsResponse>("/api/analytics/charts");
      setCharts(res.charts);
      setGeneratedAt(res.generated_at);
    } catch (err) {
      setChartError(err instanceof Error ? err.message : "Failed to render Matplotlib charts");
    } finally {
      setLoadingCharts(false);
    }
  }, []);

  useEffect(() => {
    loadCharts();
  }, [loadCharts, analytics.total_incidents, analytics.resolved_incidents, analytics.total_assignments]);

  const rt = analytics.response_time;
  const areaMax = Math.max(...analytics.area_frequency.map((a) => a.count), 1);

  return (
    <div className="space-y-6">
      {/* NumPy Response-Time Metrics Strip */}
      <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Gauge className="h-4 w-4 text-sky-400" />
              NumPy &amp; Functional Emergency Analytics Engine
            </h2>
            <p className="text-xs text-slate-400">
              Computed via <code className="text-sky-300">np.mean</code>, <code className="text-sky-300">np.std</code>,{" "}
              <code className="text-sky-300">np.min</code>, <code className="text-sky-300">np.max</code>,{" "}
              <code className="text-sky-300">filter/map/reduce/zip</code> across {rt.count} resolved incidents.
            </p>
          </div>
          <button
            type="button"
            onClick={loadCharts}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cmd-border bg-cmd-card px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-cmd-elevated"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingCharts ? "animate-spin text-sky-400" : ""}`} />
            Re-render Matplotlib Charts
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-lg border border-cmd-border bg-cmd-card p-3">
            <div className="text-[11px] uppercase text-slate-400">Mean Time</div>
            <div className="mt-1 font-mono text-xl font-bold text-sky-300">{rt.mean} min</div>
          </div>
          <div className="rounded-lg border border-cmd-border bg-cmd-card p-3">
            <div className="text-[11px] uppercase text-slate-400">Median</div>
            <div className="mt-1 font-mono text-xl font-bold text-slate-100">{rt.median} min</div>
          </div>
          <div className="rounded-lg border border-cmd-border bg-cmd-card p-3">
            <div className="text-[11px] uppercase text-slate-400">Fastest (Min)</div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-400">{rt.min} min</div>
            {analytics.fastest_slowest.fastest && (
              <div className="font-mono text-[11px] text-slate-400">{analytics.fastest_slowest.fastest.id}</div>
            )}
          </div>
          <div className="rounded-lg border border-cmd-border bg-cmd-card p-3">
            <div className="text-[11px] uppercase text-slate-400">Slowest (Max)</div>
            <div className="mt-1 font-mono text-xl font-bold text-orange-400">{rt.max} min</div>
            {analytics.fastest_slowest.slowest && (
              <div className="font-mono text-[11px] text-slate-400">{analytics.fastest_slowest.slowest.id}</div>
            )}
          </div>
          <div className="rounded-lg border border-cmd-border bg-cmd-card p-3">
            <div className="text-[11px] uppercase text-slate-400">Std Deviation (σ)</div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-300">{rt.std} min</div>
          </div>
          <div className="rounded-lg border border-cmd-border bg-cmd-card p-3">
            <div className="text-[11px] uppercase text-slate-400">Resolution %</div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-400">
              {analytics.resolution_percentage}%
            </div>
            <div className="text-[11px] text-slate-400">
              {analytics.resolved_incidents}/{analytics.total_incidents}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Rankings: Top 3 Types + Hotspot Areas + Most Active Team */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-white">
              <Flame className="h-4 w-4 text-orange-400" />
              Top 3 Frequently Reported Incident Types
            </h3>
            {analytics.most_active_team && (
              <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs text-sky-300">
                <Trophy className="h-3.5 w-3.5" />
                Top Unit: {analytics.most_active_team.team_id} ({analytics.most_active_team.assignments})
              </span>
            )}
          </div>
          <div className="space-y-3">
            {analytics.top_incident_types.map((item, idx) => (
              <div
                key={item.type}
                className="flex items-center justify-between rounded-lg border border-cmd-border bg-cmd-card p-3"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-500/15 font-mono text-xs font-bold text-sky-300">
                    #{idx + 1}
                  </span>
                  <span className="font-medium text-white">{item.type}</span>
                </div>
                <span className="font-mono text-sm font-bold text-amber-300">{item.count} incidents</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5 space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-white">
            <MapPin className="h-4 w-4 text-sky-400" />
            Hotspot Area Rankings (Incident Frequency)
          </h3>
          <div className="space-y-2.5">
            {analytics.area_frequency.map((row, idx) => (
              <div key={row.area} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    <span className="mr-2 font-mono text-slate-400">#{idx + 1}</span>
                    {row.area}
                  </span>
                  <span className="font-mono text-slate-300">
                    {row.count} ({row.percentage}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-sky-400"
                    style={{ width: `${(row.count / areaMax) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Python Matplotlib PNG Charts */}
      <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-white">
              <BarChart3 className="h-4 w-4 text-sky-400" />
              Server-Rendered Python Matplotlib Charts (<code className="text-sky-300">/api/analytics/charts</code>)
            </h3>
            <p className="text-xs text-slate-400">
              Rendered headlessly with <code className="text-slate-300">matplotlib.use(&quot;Agg&quot;)</code>
              {generatedAt ? ` · Last rendered ${generatedAt.replace("T", " ")}` : ""}
            </p>
          </div>
        </div>

        {chartError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200">{chartError}</div>
        )}

        {loadingCharts && !charts ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-64 animate-pulse rounded-xl border border-cmd-border bg-cmd-card" />
            ))}
          </div>
        ) : (
          charts && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {CHART_META.map((item) => {
                const b64 = charts[item.key];
                if (!b64) return null;
                return (
                  <div
                    key={item.key}
                    className="overflow-hidden rounded-xl border border-cmd-border bg-cmd-card/90 p-4 shadow-lg"
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-white">{item.title}</h4>
                        <p className="text-xs text-slate-400">{item.subtitle}</p>
                      </div>
                      <a
                        href={`/api/analytics/charts/${item.key}.png`}
                        download={`saferoute_${item.key}.png`}
                        className="inline-flex items-center gap-1 rounded-md border border-cmd-border bg-cmd-panel px-2.5 py-1 text-xs text-slate-300 hover:bg-cmd-elevated"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PNG
                      </a>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`data:image/png;base64,${b64}`}
                      alt={item.title}
                      className="mt-2 w-full rounded-lg border border-cmd-border/60"
                    />
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>
    </div>
  );
}

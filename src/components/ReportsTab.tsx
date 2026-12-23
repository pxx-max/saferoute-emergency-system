"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Upload,
} from "lucide-react";
import { apiFetch, AVAILABILITY_STYLES } from "@/lib/api";
import type { AreaReportRow, DataStatus, PerformanceReport } from "@/lib/types";

interface ReportsTabProps {
  onDataChanged: () => Promise<void>;
  onNotify: (type: "success" | "error", message: string) => void;
  recordVersion: number;
}

export default function ReportsTab({ onDataChanged, onNotify, recordVersion }: ReportsTabProps) {
  const [areaRows, setAreaRows] = useState<AreaReportRow[]>([]);
  const [perf, setPerf] = useState<PerformanceReport | null>(null);
  const [dataStatus, setDataStatus] = useState<DataStatus | null>(null);
  const [loading, setLoading] = useState(true);

  // Upload / Restore state
  const [incidentsCsvText, setIncidentsCsvText] = useState<string>("");
  const [incidentsFileName, setIncidentsFileName] = useState<string>("");
  const [teamsJsonText, setTeamsJsonText] = useState<string>("");
  const [teamsFileName, setTeamsFileName] = useState<string>("");
  const [assignmentsJsonText, setAssignmentsJsonText] = useState<string>("");
  const [assignmentsFileName, setAssignmentsFileName] = useState<string>("");
  const [importing, setImporting] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const [areaRes, perfRes, statusRes] = await Promise.all([
        apiFetch<{ areas: AreaReportRow[] }>("/api/reports/area"),
        apiFetch<PerformanceReport>("/api/reports/performance"),
        apiFetch<DataStatus>("/api/data/status"),
      ]);
      setAreaRows(areaRes.areas);
      setPerf(perfRes);
      setDataStatus(statusRes);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadReports();
  }, [loadReports, recordVersion]);

  function handleReadFile(
    file: File | undefined,
    setText: (s: string) => void,
    setName: (n: string) => void
  ) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setText(String(reader.result || ""));
      setName(file.name);
    };
    reader.readAsText(file);
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!incidentsCsvText && !teamsJsonText && !assignmentsJsonText) {
      onNotify("error", "Choose at least one CSV or JSON file to upload and restore.");
      return;
    }
    setImporting(true);
    try {
      const res = await apiFetch<{ imported: { incidents: number; teams: number; assignments: number } }>(
        "/api/data/import",
        {
          method: "POST",
          body: JSON.stringify({
            incidents_csv: incidentsCsvText || undefined,
            teams_json: teamsJsonText || undefined,
            assignments_json: assignmentsJsonText || undefined,
          }),
        }
      );
      onNotify(
        "success",
        `Restored ${res.imported.incidents} incidents, ${res.imported.teams} teams, ${res.imported.assignments} assignments`
      );
      setIncidentsCsvText("");
      setIncidentsFileName("");
      setTeamsJsonText("");
      setTeamsFileName("");
      setAssignmentsJsonText("");
      setAssignmentsFileName("");
      await onDataChanged();
      await loadReports();
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  async function handlePersistAction(endpoint: "/api/data/save" | "/api/data/reload" | "/api/data/reset", label: string) {
    try {
      await apiFetch(endpoint, { method: "POST" });
      onNotify("success", label);
      await onDataChanged();
      await loadReports();
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Storage operation failed");
    }
  }

  return (
    <div className="space-y-6">
      {/* Persistence, Direct Exports & Upload/Load Previous Records */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5 space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                <Database className="h-4 w-4 text-sky-400" />
                CSV &amp; JSON Persistence Controls
              </h2>
              <p className="text-xs text-slate-400">
                Active storage path:{" "}
                <code className="text-sky-300">{dataStatus?.data_dir || "loading..."}</code>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handlePersistAction("/api/data/save", "Saved incidents.csv & assignments.json to disk")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Save className="h-3.5 w-3.5" />
                Save to Disk
              </button>
              <button
                type="button"
                onClick={() => handlePersistAction("/api/data/reload", "Reloaded records from disk")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cmd-border bg-cmd-card px-3 py-1.5 text-xs text-slate-200 hover:bg-cmd-elevated"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload Disk
              </button>
              <button
                type="button"
                onClick={() => handlePersistAction("/api/data/reset", "Reset dataset to pristine Bengaluru seed")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 hover:bg-amber-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Seed
              </button>
            </div>
          </div>

          {/* Direct Download Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <a
              href="/api/export/incidents.csv"
              download="incidents.csv"
              className="flex items-center justify-between rounded-lg border border-cmd-border bg-cmd-card p-3 transition hover:border-sky-400"
            >
              <div>
                <div className="font-mono text-xs font-bold text-sky-300">incidents.csv</div>
                <div className="text-[11px] text-slate-400">
                  {dataStatus?.counts.incidents ?? 0} rows · csv.DictWriter
                </div>
              </div>
              <Download className="h-4 w-4 text-sky-400" />
            </a>

            <a
              href="/api/export/assignments.json"
              download="assignments.json"
              className="flex items-center justify-between rounded-lg border border-cmd-border bg-cmd-card p-3 transition hover:border-sky-400"
            >
              <div>
                <div className="font-mono text-xs font-bold text-amber-300">assignments.json</div>
                <div className="text-[11px] text-slate-400">
                  {dataStatus?.counts.assignments ?? 0} records · json.dump
                </div>
              </div>
              <Download className="h-4 w-4 text-amber-300" />
            </a>

            <a
              href="/api/export/teams.json"
              download="teams.json"
              className="flex items-center justify-between rounded-lg border border-cmd-border bg-cmd-card p-3 transition hover:border-sky-400"
            >
              <div>
                <div className="font-mono text-xs font-bold text-emerald-300">teams.json</div>
                <div className="text-[11px] text-slate-400">
                  {dataStatus?.counts.teams ?? 0} units · json.dump
                </div>
              </div>
              <Download className="h-4 w-4 text-emerald-300" />
            </a>
          </div>
        </div>

        {/* Upload / Load Previous Records */}
        <form
          onSubmit={handleImport}
          className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5 space-y-3 lg:col-span-5"
        >
          <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-white">
            <Upload className="h-4 w-4 text-sky-400" />
            Upload / Load Previous Records
          </h3>
          <p className="text-xs text-slate-400">
            Restore saved <code className="text-slate-300">incidents.csv</code>,{" "}
            <code className="text-slate-300">assignments.json</code>, or{" "}
            <code className="text-slate-300">teams.json</code> backups at any time.
          </p>

          <div className="space-y-2 text-xs">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-cmd-border bg-cmd-card px-3 py-2 hover:border-sky-400">
              <span className="truncate text-slate-300">
                {incidentsFileName ? `CSV: ${incidentsFileName}` : "Choose incidents.csv..."}
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => handleReadFile(e.target.files?.[0], setIncidentsCsvText, setIncidentsFileName)}
              />
              <span className="font-mono text-sky-400">Browse</span>
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-cmd-border bg-cmd-card px-3 py-2 hover:border-sky-400">
              <span className="truncate text-slate-300">
                {assignmentsFileName ? `JSON: ${assignmentsFileName}` : "Choose assignments.json..."}
              </span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => handleReadFile(e.target.files?.[0], setAssignmentsJsonText, setAssignmentsFileName)}
              />
              <span className="font-mono text-sky-400">Browse</span>
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-cmd-border bg-cmd-card px-3 py-2 hover:border-sky-400">
              <span className="truncate text-slate-300">
                {teamsFileName ? `JSON: ${teamsFileName}` : "Choose teams.json (optional)..."}
              </span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => handleReadFile(e.target.files?.[0], setTeamsJsonText, setTeamsFileName)}
              />
              <span className="font-mono text-sky-400">Browse</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={importing || (!incidentsCsvText && !teamsJsonText && !assignmentsJsonText)}
            className="w-full rounded-lg bg-sky-500 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-40"
          >
            {importing ? "Restoring Records..." : "Load Uploaded Records into System"}
          </button>
        </form>
      </div>

      {/* Report 1: Area-wise Incident Report */}
      <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-white">
              <FileSpreadsheet className="h-4 w-4 text-sky-400" />
              Area-wise Incident Report
            </h3>
            <p className="text-xs text-slate-400">
              Grouped by Bengaluru zone with total counts, severity breakdown, unresolved queue, and average resolution
              time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/reports/area?format=csv"
              className="inline-flex items-center gap-1 rounded-lg border border-cmd-border bg-cmd-card px-3 py-1.5 text-xs text-slate-200 hover:bg-cmd-elevated"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              CSV
            </a>
            <a
              href="/api/reports/area?format=json&download=true"
              className="inline-flex items-center gap-1 rounded-lg border border-cmd-border bg-cmd-card px-3 py-1.5 text-xs text-slate-200 hover:bg-cmd-elevated"
            >
              <Download className="h-3.5 w-3.5 text-amber-300" />
              JSON
            </a>
            <a
              href="/api/reports/area?format=html"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Printer className="h-3.5 w-3.5" />
              Printable Report
            </a>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-cmd-border bg-cmd-card/90 uppercase text-slate-400">
              <tr>
                <th className="px-3 py-2.5">Area / Zone</th>
                <th className="px-3 py-2.5">Total</th>
                <th className="px-3 py-2.5">Resolved</th>
                <th className="px-3 py-2.5">Unresolved</th>
                <th className="px-3 py-2.5 text-red-400">Critical</th>
                <th className="px-3 py-2.5 text-orange-400">High</th>
                <th className="px-3 py-2.5 text-amber-300">Medium</th>
                <th className="px-3 py-2.5 text-emerald-400">Low</th>
                <th className="px-3 py-2.5">Most Common</th>
                <th className="px-3 py-2.5">Avg Res.</th>
                <th className="px-3 py-2.5">Resolution %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cmd-border/60 text-slate-200">
              {loading && areaRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-3 py-6 text-center text-slate-400">
                    Generating area-wise report...
                  </td>
                </tr>
              ) : (
                areaRows.map((r) => (
                  <tr key={r.area} className="hover:bg-cmd-card/60">
                    <td className="px-3 py-2.5 font-semibold text-white">{r.area}</td>
                    <td className="px-3 py-2.5 font-mono font-bold">{r.total}</td>
                    <td className="px-3 py-2.5 font-mono text-emerald-400">{r.resolved}</td>
                    <td className="px-3 py-2.5 font-mono text-rose-400">{r.unresolved}</td>
                    <td className="px-3 py-2.5 font-mono text-red-400">{r.severity.Critical}</td>
                    <td className="px-3 py-2.5 font-mono text-orange-400">{r.severity.High}</td>
                    <td className="px-3 py-2.5 font-mono text-amber-300">{r.severity.Medium}</td>
                    <td className="px-3 py-2.5 font-mono text-emerald-400">{r.severity.Low}</td>
                    <td className="px-3 py-2.5">{r.most_common_type || "—"}</td>
                    <td className="px-3 py-2.5 font-mono">{r.avg_resolution_time}m</td>
                    <td className="px-3 py-2.5 font-mono">{r.resolution_percentage}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Report 2: Emergency Response Performance Report */}
      <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-white">
              <FileText className="h-4 w-4 text-sky-400" />
              Emergency Response Performance Report
            </h3>
            <p className="text-xs text-slate-400">
              Team dispatch counts, average/fastest/slowest resolution times, resolution %, and embedded Matplotlib
              performance chart.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/reports/performance?format=csv"
              className="inline-flex items-center gap-1 rounded-lg border border-cmd-border bg-cmd-card px-3 py-1.5 text-xs text-slate-200 hover:bg-cmd-elevated"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              CSV
            </a>
            <a
              href="/api/reports/performance?format=json&download=true"
              className="inline-flex items-center gap-1 rounded-lg border border-cmd-border bg-cmd-card px-3 py-1.5 text-xs text-slate-200 hover:bg-cmd-elevated"
            >
              <Download className="h-3.5 w-3.5 text-amber-300" />
              JSON
            </a>
            <a
              href="/api/reports/performance?format=html"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Printer className="h-3.5 w-3.5" />
              Printable Report + Charts
            </a>
          </div>
        </div>

        {perf && (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="overflow-x-auto xl:col-span-7">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-cmd-border bg-cmd-card/90 uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Team</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Dispatches</th>
                    <th className="px-3 py-2.5">Resolved</th>
                    <th className="px-3 py-2.5">Res. %</th>
                    <th className="px-3 py-2.5">Avg (min)</th>
                    <th className="px-3 py-2.5">Min / Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cmd-border/60 text-slate-200">
                  {perf.teams.map((t) => (
                    <tr key={t.team_id} className="hover:bg-cmd-card/60">
                      <td className="px-3 py-2.5">
                        <div className="font-mono font-bold text-sky-300">{t.team_id}</div>
                        <div className="text-[11px] text-slate-400">{t.name}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${AVAILABILITY_STYLES[t.availability]}`}>
                          {t.availability}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold">{t.dispatches}</td>
                      <td className="px-3 py-2.5 font-mono text-emerald-400">{t.resolved}</td>
                      <td className="px-3 py-2.5 font-mono">{t.resolution_percentage}%</td>
                      <td className="px-3 py-2.5 font-mono text-amber-300">{t.avg_resolution_time}m</td>
                      <td className="px-3 py-2.5 font-mono text-slate-400">
                        {t.fastest_resolution}m / {t.slowest_resolution}m
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {perf.chart && (
              <div className="rounded-xl border border-cmd-border bg-cmd-card/85 p-3 xl:col-span-5">
                <div className="mb-2 text-xs font-semibold text-slate-300">
                  Embedded Matplotlib Team Performance Chart
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`data:image/png;base64,${perf.chart}`}
                  alt="Emergency Response Performance Chart"
                  className="w-full rounded-lg border border-cmd-border/60"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

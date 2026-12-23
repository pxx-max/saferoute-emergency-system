"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  LayoutDashboard,
  RefreshCw,
  Shield,
  Siren,
  Users,
} from "lucide-react";
import AnalyticsTab from "@/components/AnalyticsTab";
import DispatchModal from "@/components/DispatchModal";
import IncidentsTab from "@/components/IncidentsTab";
import OverviewTab from "@/components/OverviewTab";
import ReportsTab from "@/components/ReportsTab";
import TeamsTab from "@/components/TeamsTab";
import { apiFetch } from "@/lib/api";
import type {
  AnalyticsSummary,
  Assignment,
  Incident,
  ResponseTeam,
  Severity,
  SystemMeta,
} from "@/lib/types";

export type TabKey = "overview" | "incidents" | "teams" | "analytics" | "reports";
const VALID_TABS: TabKey[] = ["overview", "incidents", "teams", "analytics", "reports"];

export default function DashboardApp() {
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab") as TabKey | null;

  const [activeTab, setActiveTab] = useState<TabKey>(
    requestedTab && VALID_TABS.includes(requestedTab) ? requestedTab : "overview"
  );
  const [severityJump, setSeverityJump] = useState<Severity | "All">("All");

  useEffect(() => {
    if (requestedTab && VALID_TABS.includes(requestedTab)) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [unresolved, setUnresolved] = useState<Incident[]>([]);
  const [teams, setTeams] = useState<ResponseTeam[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [meta, setMeta] = useState<SystemMeta | null>(null);

  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [recordVersion, setRecordVersion] = useState(0);

  // Dispatch modal state
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [dispatchIncident, setDispatchIncident] = useState<Incident | null>(null);
  const [dispatchTeam, setDispatchTeam] = useState<ResponseTeam | null>(null);

  // Toast notification
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const notify = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(id);
  }, [toast]);

  const refreshAll = useCallback(async () => {
    try {
      setApiError(null);
      const [incData, unresData, teamData, asgData, anData, metaData] = await Promise.all([
        apiFetch<Incident[]>("/api/incidents"),
        apiFetch<Incident[]>("/api/incidents/unresolved"),
        apiFetch<ResponseTeam[]>("/api/teams"),
        apiFetch<Assignment[]>("/api/assignments"),
        apiFetch<AnalyticsSummary>("/api/analytics"),
        apiFetch<SystemMeta>("/api/meta"),
      ]);
      setIncidents(incData);
      setUnresolved(unresData);
      setTeams(teamData);
      setAssignments(asgData);
      setAnalytics(anData);
      setMeta(metaData);
      setRecordVersion((v) => v + 1);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Unable to reach SafeRoute Python API");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  function openDispatchForIncident(incident: Incident) {
    setDispatchIncident(incident);
    setDispatchTeam(null);
    setDispatchOpen(true);
  }

  function openDispatchForTeam(team: ResponseTeam) {
    setDispatchTeam(team);
    setDispatchIncident(null);
    setDispatchOpen(true);
  }

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; badge?: string | number }[] = [
    { key: "overview", label: "Command Center", icon: <LayoutDashboard className="h-4 w-4" /> },
    {
      key: "incidents",
      label: "Incidents",
      icon: <AlertTriangle className="h-4 w-4" />,
      badge: analytics?.unresolved_incidents,
    },
    {
      key: "teams",
      label: "Response Teams",
      icon: <Users className="h-4 w-4" />,
      badge: analytics ? `${analytics.teams_available}/${analytics.teams_total}` : undefined,
    },
    { key: "analytics", label: "Analytics & Charts", icon: <BarChart3 className="h-4 w-4" /> },
    { key: "reports", label: "Reports & Data", icon: <FileSpreadsheet className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Tactical Command Bar */}
      <header className="sticky top-0 z-30 border-b border-cmd-border bg-cmd-bg/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-cmd-border bg-cmd-panel px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-amber-500/50 hover:text-amber-300"
              title="Return to 3D Tactical City Grid"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              3D Grid
            </Link>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-400 shadow-inner">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">SafeRoute</h1>
                <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-amber-300">
                  Command Center
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Emergency Response &amp; Incident Management System · Bengaluru Metro Grid
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-lg border border-cmd-border bg-cmd-panel px-3 py-1.5 text-xs sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-300">FastAPI Serverless</span>
              {analytics && (
                <span className="font-mono text-cyan-300">
                  · {analytics.unresolved_incidents} Open · {analytics.teams_available} Units Ready
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setDispatchIncident(null);
                setDispatchTeam(null);
                setDispatchOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
            >
              <Siren className="h-4 w-4" />
              Quick Dispatch
            </button>

            <button
              type="button"
              onClick={refreshAll}
              className="rounded-lg border border-cmd-border bg-cmd-panel p-2 text-slate-300 hover:bg-cmd-card hover:text-white"
              title="Refresh live data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-amber-400" : ""}`} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <nav className="flex gap-1 overflow-x-auto pb-2">
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    if (tab.key !== "incidents") setSeverityJump("All");
                    setActiveTab(tab.key);
                  }}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? "bg-cmd-card text-amber-300 border border-amber-500/45 shadow"
                      : "text-slate-400 hover:bg-cmd-panel hover:text-slate-200"
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                        active ? "bg-amber-500/20 text-amber-200" : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl ${
              toast.type === "success"
                ? "border-emerald-500/50 bg-slate-900/95 text-emerald-200"
                : "border-red-500/50 bg-slate-900/95 text-red-200"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {apiError && (
          <div className="mb-5 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
            <div className="font-semibold">API Connection Error</div>
            <div className="text-xs opacity-90">{apiError}</div>
          </div>
        )}

        {loading || !analytics || !meta ? (
          <div className="flex h-72 flex-col items-center justify-center gap-3 rounded-2xl border border-cmd-border bg-cmd-panel/60">
            <Activity className="h-7 w-7 animate-spin text-amber-400" />
            <p className="font-mono text-xs text-slate-400">Initializing SafeRoute Tactical Telemetry...</p>
          </div>
        ) : (
          <>
            {activeTab === "overview" && (
              <OverviewTab
                analytics={analytics}
                unresolvedIncidents={unresolved}
                onNavigateTab={(tab, sev) => {
                  if (sev) setSeverityJump(sev);
                  setActiveTab(tab);
                }}
                onQuickDispatch={openDispatchForIncident}
              />
            )}

            {activeTab === "incidents" && (
              <IncidentsTab
                incidents={incidents}
                meta={meta}
                initialSeverityFilter={severityJump}
                onRefresh={refreshAll}
                onOpenDispatch={openDispatchForIncident}
                onNotify={notify}
              />
            )}

            {activeTab === "teams" && (
              <TeamsTab
                teams={teams}
                assignments={assignments}
                meta={meta}
                onRefresh={refreshAll}
                onOpenDispatchForTeam={openDispatchForTeam}
                onNotify={notify}
              />
            )}

            {activeTab === "analytics" && <AnalyticsTab analytics={analytics} />}

            {activeTab === "reports" && (
              <ReportsTab onDataChanged={refreshAll} onNotify={notify} recordVersion={recordVersion} />
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-cmd-border/80 bg-cmd-bg/90 py-3.5 text-center text-xs text-slate-500">
        SafeRoute Emergency Response &amp; Incident Management System · FastAPI + Python 3.12 + NumPy + Next.js + Three.js ·{" "}
        <Link href="/" className="text-amber-400 hover:underline">
          3D Landing Page (/)
        </Link>{" "}
        ·{" "}
        <a href="/api/docs" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline">
          OpenAPI Docs (/api/docs)
        </a>
      </footer>

      {/* Shared Strict Dispatch Modal */}
      <DispatchModal
        open={dispatchOpen}
        preselectedIncident={dispatchIncident}
        preselectedTeam={dispatchTeam}
        incidents={incidents}
        teams={teams}
        onClose={() => setDispatchOpen(false)}
        onDispatched={refreshAll}
        onNotify={notify}
      />
    </div>
  );
}

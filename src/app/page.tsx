"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Cpu,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Layers,
  Radio,
  Shield,
  Siren,
  Users,
} from "lucide-react";
import InspectorDrawer from "@/components/three/InspectorDrawer";
import StaticFallback from "@/components/three/StaticFallback";
import {
  FALLBACK_ANALYTICS,
  HOTSPOT_CONFIGS,
  type HotspotId,
} from "@/components/three/types";
import { apiFetch } from "@/lib/api";
import type { AnalyticsSummary } from "@/lib/types";

// Client-only dynamic import with immediate 2D tactical blueprint poster
const SafeRouteCanvas = dynamic(
  () => import("@/components/three/SafeRouteCanvas"),
  {
    ssr: false,
    loading: () => <StaticFallback isPoster />,
  }
);

const STAGES = [
  { id: "01", label: "Establishing Grid" },
  { id: "02", label: "Cutaway Triage" },
  { id: "03", label: "Dispatch Core" },
  { id: "04", label: "Command Dock" },
];

export default function SafeRouteLandingPage() {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollProgressRef = useRef<number>(0);

  const [analytics, setAnalytics] = useState<AnalyticsSummary>(FALLBACK_ANALYTICS);
  const [liveConnected, setLiveConnected] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState<HotspotId | null>(null);
  const [activeStage, setActiveStage] = useState<number>(0);
  const [liteMode, setLiteMode] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  // Detect OS prefers-reduced-motion automatically
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Fetch live telemetry from Python FastAPI /api/analytics
  useEffect(() => {
    let mounted = true;
    apiFetch<AnalyticsSummary>("/api/analytics")
      .then((data) => {
        if (mounted) {
          setAnalytics(data);
          setLiveConnected(true);
        }
      })
      .catch(() => {
        // Keep seeded fallback telemetry so UI remains crisp offline/hydrating
      });
    return () => {
      mounted = false;
    };
  }, []);

  // GSAP ScrollTrigger choreography across the 4 scroll chapters
  useEffect(() => {
    if (typeof window === "undefined" || !scrollContainerRef.current) return;
    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: scrollContainerRef.current,
        start: "top top",
        end: "bottom bottom",
        scrub: reducedMotion ? false : 0.65,
        onUpdate: (self) => {
          if (!reducedMotion) {
            scrollProgressRef.current = self.progress;
          }
          const stageIdx = Math.min(3, Math.floor(self.progress * 3.99));
          setActiveStage(stageIdx);
        },
      });

      if (!reducedMotion) {
        gsap.utils.toArray<HTMLElement>("[data-reveal-card]").forEach((card) => {
          gsap.fromTo(
            card,
            { opacity: 0.25, y: 28 },
            {
              opacity: 1,
              y: 0,
              ease: "power2.out",
              scrollTrigger: {
                trigger: card,
                start: "top 86%",
                end: "top 48%",
                scrub: 0.4,
              },
            }
          );
        });
      }
    }, scrollContainerRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  function handleToggleHotspot(id: HotspotId) {
    setActiveHotspot((prev) => (prev === id ? null : id));
  }

  return (
    <div className="relative min-h-screen bg-[#0B0D10] text-gray-100 selection:bg-amber-500 selection:text-slate-950">
      {/* Fixed 3D Tactical City Grid Canvas (or 2D Static Blueprint in Lite Mode) */}
      <div className="fixed inset-0 z-0 h-screen w-screen">
        <SafeRouteCanvas
          scrollProgressRef={scrollProgressRef}
          activeHotspot={activeHotspot}
          onSelectHotspot={handleToggleHotspot}
          liteMode={liteMode}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* Persistent Frosted-Glass Top Navigation Bar */}
      <header className="fixed inset-x-0 top-0 z-30 border-b border-white/10 bg-[#0B0D10]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/45 bg-amber-500/15 text-amber-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white">SafeRoute</span>
                <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  PS-16 · 3D GRID
                </span>
              </div>
              <p className="hidden text-[11px] text-gray-400 sm:block">
                Emergency Response &amp; Incident Management System
              </p>
            </div>
          </div>

          {/* Live Telemetry Pills */}
          <div className="hidden items-center gap-2 xl:flex">
            <button
              type="button"
              onClick={() => handleToggleHotspot("beacon")}
              className="inline-flex items-center gap-2 rounded-full border border-red-500/40 bg-[#0B0D10]/85 px-3 py-1 font-mono text-xs text-gray-100 transition hover:border-red-400"
            >
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
              <span>{analytics.unresolved_incidents} Unresolved</span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleHotspot("ring")}
              className="inline-flex items-center gap-2 rounded-full border border-cyan-500/40 bg-[#0B0D10]/85 px-3 py-1 font-mono text-xs text-gray-100 transition hover:border-cyan-400"
            >
              <span className="h-2 w-2 rounded-full bg-cyan-400" />
              <span>
                {analytics.teams_available}/{analytics.teams_total} Units Ready
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleHotspot("core")}
              className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-[#0B0D10]/85 px-3 py-1 font-mono text-xs text-gray-100 transition hover:border-amber-400"
            >
              <Radio className="h-3 w-3 text-amber-400" />
              <span>
                {analytics.response_time.mean}m Avg · {analytics.resolution_percentage}% Resolved
              </span>
            </button>
          </div>

          {/* Right Controls: Persistent Lite / Static Mode Toggle + Launch CTA */}
          <div className="flex items-center gap-2">
            {reducedMotion && (
              <span className="hidden rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 font-mono text-[10px] text-cyan-200 md:inline-block">
                REDUCED MOTION
              </span>
            )}

            <button
              type="button"
              onClick={() => setLiteMode((v) => !v)}
              aria-pressed={liteMode}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-mono text-xs font-semibold transition ${
                liteMode
                  ? "border-amber-400 bg-amber-500/20 text-amber-200"
                  : "border-white/15 bg-white/[0.05] text-gray-200 hover:bg-white/10"
              }`}
              title="Toggle WebGL & post-processing vs 2D Tactical Blueprint"
            >
              {liteMode ? <EyeOff className="h-3.5 w-3.5 text-amber-300" /> : <Eye className="h-3.5 w-3.5 text-cyan-300" />}
              <span>{liteMode ? "Lite Mode: ON" : "Lite / Static Mode"}</span>
            </button>

            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
            >
              <span>Launch Command Center</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Left Vertical Camera Keyframe Progress Indicator */}
      <div className="pointer-events-none fixed bottom-6 left-6 z-20 hidden flex-col gap-2 rounded-2xl border border-white/10 bg-[#0B0D10]/80 p-3 backdrop-blur-md lg:flex">
        {STAGES.map((st, idx) => {
          const current = activeStage === idx;
          return (
            <div key={st.id} className="flex items-center gap-2.5 font-mono text-[11px]">
              <span
                className={`h-2 w-2 rounded-full transition ${
                  current ? "bg-amber-400 shadow-[0_0_8px_#F59E0B]" : "bg-gray-600"
                }`}
              />
              <span className={current ? "font-bold text-amber-300" : "text-gray-400"}>
                {st.id} · {st.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Right-Docked 3D Hotspot Telemetry Inspector Drawer */}
      <InspectorDrawer
        activeHotspot={activeHotspot}
        analytics={analytics}
        onSelectHotspot={setActiveHotspot}
        onClose={() => setActiveHotspot(null)}
      />

      {/* 4-Stage Scroll Choreography Overlay (pointer-events-none wrapper lets 3D hotspots stay clickable) */}
      <div ref={scrollContainerRef} className="pointer-events-none relative z-10">
        {/* ===============================================================
            KEYFRAME 1: HERO ESTABLISHING SHOT
            =============================================================== */}
        <section className="mx-auto flex min-h-screen max-w-7xl items-center px-4 pt-24 pb-16 sm:px-6">
          <div className="pointer-events-auto max-w-xl rounded-3xl border border-white/15 bg-[#0B0D10]/82 p-7 shadow-2xl backdrop-blur-md sm:p-9">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
              {liveConnected ? "Live FastAPI Telemetry Active" : "Tactical Telemetry Ready"} · Bengaluru Grid
            </div>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
              Real-Time Emergency{" "}
              <span className="text-amber-400">Incident Triage</span> &amp;{" "}
              <span className="text-cyan-400">Unit Dispatch</span>.
            </h1>

            <p className="mt-4 text-sm leading-relaxed text-gray-200 sm:text-base">
              SafeRoute unifies emergency registration, regex incident search, availability-locked response unit
              routing, and NumPy analytics into a high-contrast tactical command center.
            </p>

            {/* Live Telemetry Mini-Grid */}
            <div className="mt-6 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="font-mono text-[10px] uppercase text-gray-400">Unresolved</div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-red-400">
                  {analytics.unresolved_incidents}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="font-mono text-[10px] uppercase text-gray-400">Units Ready</div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-cyan-300">
                  {analytics.teams_available}/{analytics.teams_total}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="font-mono text-[10px] uppercase text-gray-400">Avg Response</div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-amber-300">
                  {analytics.response_time.mean}m
                </div>
              </div>
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:bg-amber-400"
              >
                <Siren className="h-4 w-4" />
                Launch Command Center
              </Link>
              <Link
                href="/dashboard?tab=analytics"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-5 py-3 text-sm font-semibold text-white transition hover:border-cyan-400/60 hover:bg-white/10"
              >
                <BarChart3 className="h-4 w-4 text-cyan-400" />
                View Live Analytics
              </Link>
            </div>

            {/* Hotspot Quick Triggers */}
            <div className="mt-6 border-t border-white/10 pt-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-gray-400">
                Interactive 3D Hotspots (Click in scene or select below):
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {HOTSPOT_CONFIGS.map((hs, idx) => (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => handleToggleHotspot(hs.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 font-mono text-xs text-gray-200 transition hover:border-amber-400/60 hover:text-white"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: hs.accentHex }}
                    />
                    0{idx + 1} · {hs.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ===============================================================
            KEYFRAME 2: EXPLODED / ELEVATED CUTAWAY (INCIDENT TRIAGE)
            =============================================================== */}
        <section className="mx-auto flex min-h-screen max-w-7xl items-center px-4 py-20 sm:px-6">
          <div
            data-reveal-card
            className="pointer-events-auto max-w-lg rounded-3xl border border-red-500/30 bg-[#0B0D10]/84 p-7 shadow-2xl backdrop-blur-md"
          >
            <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-red-400">
              <Layers className="h-4 w-4" />
              Stage 02 · Exploded Cutaway — Incident Triage
            </div>
            <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              Severity-Ranked Emergency Beacons Across Bengaluru
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-gray-200">
              As the city grid separates into elevation strata, severity-coded beacons surface active alerts across{" "}
              <strong className="text-white">
                Electronic City, Koramangala, Whitefield, Indiranagar, MG Road, and Hebbal
              </strong>
              . Python&apos;s <code className="text-amber-300">stream_unresolved_incidents()</code> generator lazily
              prioritizes Critical emergencies first.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5 font-mono text-xs">
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-red-200">
                Critical: <strong className="text-base text-red-400">{analytics.severity_breakdown.Critical}</strong>
              </div>
              <div className="rounded-xl border border-orange-500/35 bg-orange-500/10 p-3 text-orange-200">
                High: <strong className="text-base text-orange-400">{analytics.severity_breakdown.High}</strong>
              </div>
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-amber-200">
                Medium: <strong className="text-base text-amber-300">{analytics.severity_breakdown.Medium}</strong>
              </div>
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-emerald-200">
                Low: <strong className="text-base text-emerald-400">{analytics.severity_breakdown.Low}</strong>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setActiveHotspot("beacon")}
                className="rounded-xl border border-red-500/50 bg-red-500/15 px-4 py-2 text-xs font-bold text-red-200 transition hover:bg-red-500/25"
              >
                Inspect Beacon Hotspot
              </button>
              <Link
                href="/dashboard?tab=incidents"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Open Incident Registry
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* ===============================================================
            KEYFRAME 3: MACRO MATERIAL / SHADER INSPECTION (DISPATCH CORE)
            =============================================================== */}
        <section className="mx-auto flex min-h-screen max-w-7xl items-center justify-end px-4 py-20 sm:px-6">
          <div
            data-reveal-card
            className="pointer-events-auto max-w-lg rounded-3xl border border-cyan-500/30 bg-[#0B0D10]/84 p-7 shadow-2xl backdrop-blur-md"
          >
            <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              <Cpu className="h-4 w-4" />
              Stage 03 · Macro Shader Inspection — Dispatch &amp; Routing
            </div>
            <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              Availability-Locked Dispatch &amp; Live Corridor Shaders
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-gray-200">
              Custom GLSL corridor shaders pulse Signal Amber and Telemetry Cyan along active response avenues while
              orbiting telemetry rings track every unit from{" "}
              <code className="text-cyan-300">Dispatched → En Route → On-Scene → Resolved</code>.
            </p>

            <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-3.5 text-xs text-gray-200">
              <div className="font-mono font-semibold text-amber-300">
                @require_available_team · HTTP 400 Safety Interlock
              </div>
              <p className="mt-1 text-gray-300">
                Busy and Offline units are strictly blocked on both the FastAPI serverless layer and the tactical
                dispatch modal. Resolving an incident records exact minutes and releases the unit back to{" "}
                <span className="text-emerald-400">Available</span>.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setActiveHotspot("ring")}
                className="rounded-xl border border-cyan-500/50 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25"
              >
                Inspect Fleet Ring Hotspot
              </button>
              <Link
                href="/dashboard?tab=teams"
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-400"
              >
                Dispatch Response Units
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* ===============================================================
            KEYFRAME 4: CLEAN CTA DOCK
            =============================================================== */}
        <section className="mx-auto flex min-h-screen max-w-6xl items-end justify-center px-4 pb-16 pt-24 sm:px-6">
          <div
            data-reveal-card
            className="pointer-events-auto w-full rounded-3xl border border-amber-500/35 bg-[#0B0D10]/88 p-7 shadow-2xl backdrop-blur-md sm:p-9"
          >
            <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 md:flex-row md:items-center">
              <div>
                <div className="font-mono text-xs font-bold uppercase tracking-widest text-amber-400">
                  Stage 04 · Tactical Command Dock
                </div>
                <h2 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
                  Enter the Full-Stack SafeRoute Command Center
                </h2>
                <p className="mt-1 text-sm text-gray-300">
                  Direct module access backed by FastAPI, NumPy analytics, and CSV/JSON cloud-ready persistence.
                </p>
              </div>
              <Link
                href="/dashboard"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:bg-amber-400"
              >
                <Siren className="h-4 w-4" />
                Launch Command Center (/dashboard)
              </Link>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <Link
                href="/dashboard?tab=incidents"
                className="group rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-red-400/60 hover:bg-white/[0.07]"
              >
                <AlertTriangle className="h-5 w-5 text-red-400" />
                <div className="mt-2.5 text-sm font-bold text-white">Module A · Incidents</div>
                <p className="mt-1 text-xs text-gray-300">
                  Register, regex search, filter by severity, and update emergency incidents.
                </p>
              </Link>

              <Link
                href="/dashboard?tab=teams"
                className="group rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-cyan-400/60 hover:bg-white/[0.07]"
              >
                <Users className="h-5 w-5 text-cyan-400" />
                <div className="mt-2.5 text-sm font-bold text-white">Module B · Response Teams</div>
                <p className="mt-1 text-xs text-gray-300">
                  Verify unit availability, dispatch available squads, and record resolution times.
                </p>
              </Link>

              <Link
                href="/dashboard?tab=analytics"
                className="group rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-amber-400/60 hover:bg-white/[0.07]"
              >
                <Activity className="h-5 w-5 text-amber-400" />
                <div className="mt-2.5 text-sm font-bold text-white">Module C · Analytics</div>
                <p className="mt-1 text-xs text-gray-300">
                  Top 3 types, Bengaluru hotspots, NumPy stats, and Python vector charts.
                </p>
              </Link>

              <Link
                href="/dashboard?tab=reports"
                className="group rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-emerald-400/60 hover:bg-white/[0.07]"
              >
                <FileSpreadsheet className="h-5 w-5 text-emerald-400" />
                <div className="mt-2.5 text-sm font-bold text-white">Module D · Reports &amp; I/O</div>
                <p className="mt-1 text-xs text-gray-300">
                  Export/upload CSV &amp; JSON records, Area-wise Reports, and Performance Reports.
                </p>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

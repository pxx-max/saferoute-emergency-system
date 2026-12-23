"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  PlusCircle,
  Power,
  ShieldCheck,
  Siren,
  Users,
} from "lucide-react";
import {
  apiFetch,
  AVAILABILITY_STYLES,
  RESPONSE_STEPS,
  SEVERITY_STYLES,
  TEAM_ID_RE,
} from "@/lib/api";
import type {
  Assignment,
  AvailabilityCheck,
  ResponseStatus,
  ResponseTeam,
  SystemMeta,
} from "@/lib/types";

interface TeamsTabProps {
  teams: ResponseTeam[];
  assignments: Assignment[];
  meta: SystemMeta;
  onRefresh: () => Promise<void>;
  onOpenDispatchForTeam: (team: ResponseTeam) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}

export default function TeamsTab({
  teams,
  assignments,
  meta,
  onRefresh,
  onOpenDispatchForTeam,
  onNotify,
}: TeamsTabProps) {
  const [showRegister, setShowRegister] = useState(false);
  const [teamId, setTeamId] = useState("");
  const [name, setName] = useState("");
  const [specialization, setSpecialization] = useState("Fire & Rescue");
  const [baseLocation, setBaseLocation] = useState("Electronic City");
  const [availability, setAvailability] = useState<"Available" | "Offline">("Available");
  const [submitting, setSubmitting] = useState(false);

  // Live availability verification cache per card
  const [verifiedMap, setVerifiedMap] = useState<Record<string, AvailabilityCheck>>({});

  // Resolution time inputs keyed by assignment_id
  const [resolutionMinutes, setResolutionMinutes] = useState<Record<string, string>>({});
  const [showHistory, setShowHistory] = useState(false);

  const activeAssignments = assignments.filter((a) => a.response_status !== "Resolved");
  const resolvedAssignments = assignments.filter((a) => a.response_status === "Resolved");

  async function handleRegisterTeam(e: React.FormEvent) {
    e.preventDefault();
    if (teamId.trim() && !TEAM_ID_RE.test(teamId.trim())) {
      onNotify("error", "Team ID must match TEAM-XX (2+ digits, e.g. TEAM-07) or be blank.");
      return;
    }
    if (name.trim().length < 2) {
      onNotify("error", "Team Name must be at least 2 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiFetch<ResponseTeam>("/api/teams", {
        method: "POST",
        body: JSON.stringify({
          team_id: teamId.trim() ? teamId.trim().toUpperCase() : undefined,
          name: name.trim(),
          specialization,
          availability,
          base_location: baseLocation,
        }),
      });
      onNotify("success", `Registered ${created.team_id} (${created.name})`);
      setTeamId("");
      setName("");
      setShowRegister(false);
      await onRefresh();
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Failed to register team");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyAvailability(tId: string) {
    try {
      const check = await apiFetch<AvailabilityCheck>(`/api/teams/${tId}/availability`);
      setVerifiedMap((prev) => ({ ...prev, [tId]: check }));
      onNotify(
        check.can_dispatch ? "success" : "error",
        `${check.team_id}: ${check.availability} — ${check.reason}`
      );
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Verification failed");
    }
  }

  async function handleToggleOffline(team: ResponseTeam) {
    const next = team.availability === "Offline" ? "Available" : "Offline";
    try {
      await apiFetch(`/api/teams/${team.team_id}`, {
        method: "PUT",
        body: JSON.stringify({ availability: next }),
      });
      onNotify("success", `${team.team_id} set to ${next}`);
      await onRefresh();
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Cannot update availability");
    }
  }

  async function handleAdvanceStatus(asg: Assignment, targetStatus: ResponseStatus) {
    let mins: number | undefined = undefined;
    if (targetStatus === "Resolved") {
      const raw = (resolutionMinutes[asg.assignment_id] ?? "25").trim();
      const parsed = Number(raw);
      if (!raw || Number.isNaN(parsed) || parsed <= 0) {
        onNotify("error", "Enter a valid resolution time in minutes (> 0) before resolving.");
        return;
      }
      mins = parsed;
    }
    try {
      await apiFetch(`/api/assignments/${asg.assignment_id}/status`, {
        method: "PUT",
        body: JSON.stringify({
          response_status: targetStatus,
          resolution_time: mins,
        }),
      });
      onNotify(
        "success",
        targetStatus === "Resolved"
          ? `Resolved ${asg.incident_id} in ${mins} min — ${asg.team_id} is now Available`
          : `${asg.assignment_id} advanced to ${targetStatus}`
      );
      await onRefresh();
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Status update failed");
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cmd-border bg-cmd-panel/90 p-4">
        <div>
          <h2 className="text-base font-semibold text-white">Emergency Response Units &amp; Dispatch Control</h2>
          <p className="text-xs text-slate-400">
            <span className="text-emerald-400 font-semibold">
              {teams.filter((t) => t.availability === "Available").length} Available
            </span>{" "}
            ·{" "}
            <span className="text-amber-300 font-semibold">
              {teams.filter((t) => t.availability === "Busy").length} Busy
            </span>{" "}
            ·{" "}
            <span className="text-slate-400">
              {teams.filter((t) => t.availability === "Offline").length} Offline
            </span>{" "}
            · Next auto-ID: <code className="text-sky-300">{meta.next_team_id}</code>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowRegister((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          <PlusCircle className="h-4 w-4" />
          {showRegister ? "Close Form" : "Register Team"}
        </button>
      </div>

      {/* Register Team Form */}
      {showRegister && (
        <form
          onSubmit={handleRegisterTeam}
          className="rounded-xl border border-sky-500/40 bg-cmd-panel/95 p-5 shadow-xl space-y-4"
        >
          <h3 className="text-sm font-semibold uppercase tracking-wider text-sky-300">
            Register New Emergency Response Team
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-xs font-medium text-slate-300">Team ID (optional)</label>
              <input
                type="text"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                placeholder={meta.next_team_id}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 font-mono text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Team Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Delta HazMat Unit"
                required
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Specialization *</label>
              <select
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white"
              >
                {meta.specializations.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Base Zone</label>
              <select
                value={baseLocation}
                onChange={(e) => setBaseLocation(e.target.value)}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white"
              >
                {meta.areas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Initial Availability</label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as "Available" | "Offline")}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white"
              >
                <option value="Available">Available</option>
                <option value="Offline">Offline</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowRegister(false)}
              className="rounded-lg border border-cmd-border bg-cmd-card px-4 py-2 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-sky-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              {submitting ? "Registering..." : "Create Team"}
            </button>
          </div>
        </form>
      )}

      {/* Team Cards Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {teams.map((team) => {
          const isAvailable = team.availability === "Available";
          const verified = verifiedMap[team.team_id];
          return (
            <div
              key={team.team_id}
              className="flex flex-col justify-between rounded-xl border border-cmd-border bg-cmd-panel/90 p-5 shadow-lg"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-sky-300">{team.team_id}</span>
                      <span className="font-mono text-xs text-slate-400">· {team.base_location}</span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-white">{team.name}</h3>
                    <p className="text-xs text-slate-400">{team.specialization}</p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${AVAILABILITY_STYLES[team.availability]}`}
                  >
                    {team.availability}
                  </span>
                </div>

                {/* Active Assignment Callout if Busy */}
                {team.active_assignment ? (
                  <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                    <div className="font-semibold">
                      Active Mission: {team.active_assignment.incident_id} ({team.active_assignment.response_status})
                    </div>
                    <div className="text-amber-300/80">
                      Assignment {team.active_assignment.assignment_id} · Dispatched{" "}
                      {team.active_assignment.dispatched_at.replace("T", " ")}
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 rounded-lg border border-cmd-border/70 bg-cmd-card/60 p-2.5 text-xs text-slate-400">
                    Total historical dispatches:{" "}
                    <span className="font-mono font-semibold text-slate-200">{team.total_assignments ?? 0}</span>
                  </div>
                )}

                {verified && (
                  <div className="mt-2 text-[11px] font-mono text-slate-400">
                    Checked {verified.checked_at.slice(11)}: {verified.reason}
                  </div>
                )}
              </div>

              {/* Card Controls */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-cmd-border/70 pt-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleVerifyAvailability(team.team_id)}
                    className="inline-flex items-center gap-1 rounded-md border border-cmd-border bg-cmd-card px-2.5 py-1.5 text-xs text-slate-200 hover:bg-cmd-elevated"
                    title="Call /api/teams/:id/availability"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
                    Verify
                  </button>

                  {team.availability !== "Busy" && (
                    <button
                      type="button"
                      onClick={() => handleToggleOffline(team)}
                      className="inline-flex items-center gap-1 rounded-md border border-cmd-border bg-cmd-card px-2.5 py-1.5 text-xs text-slate-300 hover:bg-cmd-elevated"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {team.availability === "Offline" ? "Set Available" : "Set Offline"}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!isAvailable}
                  onClick={() => isAvailable && onOpenDispatchForTeam(team)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isAvailable
                      ? "bg-sky-500 text-slate-950 hover:bg-sky-400"
                      : "cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-500"
                  }`}
                >
                  {isAvailable ? (
                    <>
                      <Siren className="h-3.5 w-3.5" />
                      Dispatch
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      {team.availability}
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Response Workflow Panel (Dispatched -> En Route -> On-Scene -> Resolved) */}
      <div className="rounded-xl border border-cmd-border bg-cmd-panel/90 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-white">
              <Users className="h-4 w-4 text-sky-400" />
              Active Response Status Workflow ({activeAssignments.length})
            </h3>
            <p className="text-xs text-slate-400">
              Advance dispatches through <code className="text-sky-300">Dispatched → En Route → On-Scene → Resolved</code>
              . Resolving records resolution minutes and frees the team back to <span className="text-emerald-400">Available</span>.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="rounded-lg border border-cmd-border bg-cmd-card px-3 py-1.5 text-xs text-slate-300 hover:bg-cmd-elevated"
          >
            {showHistory ? "Hide Resolved History" : `Show Resolved History (${resolvedAssignments.length})`}
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {activeAssignments.length === 0 ? (
            <div className="rounded-lg border border-cmd-border bg-cmd-card/60 p-6 text-center text-sm text-slate-400">
              No active dispatches right now. Dispatch an Available team to an unresolved incident to begin tracking.
            </div>
          ) : (
            activeAssignments.map((asg) => {
              const currentStep = RESPONSE_STEPS.indexOf(asg.response_status);
              return (
                <div
                  key={asg.assignment_id}
                  className="rounded-xl border border-cmd-border bg-cmd-card/90 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-sky-300">{asg.assignment_id}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                      <span className="font-mono text-xs font-semibold text-white">{asg.incident_id}</span>
                      {asg.severity && (
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            SEVERITY_STYLES[asg.severity].badge
                          }`}
                        >
                          {asg.severity}
                        </span>
                      )}
                      <span className="text-sm font-medium text-slate-200">
                        {asg.incident_type} @ {asg.location}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      Unit: <span className="font-mono text-amber-300">{asg.team_id}</span> ({asg.team_name})
                    </div>
                  </div>

                  {/* Stepper + Resolution Time Input */}
                  <div className="flex flex-col justify-between gap-3 pt-1 lg:flex-row lg:items-center">
                    <div className="flex flex-wrap items-center gap-2">
                      {RESPONSE_STEPS.slice(0, 3).map((step, idx) => {
                        const done = idx <= currentStep;
                        const canAdvance = idx > currentStep;
                        return (
                          <button
                            key={step}
                            type="button"
                            disabled={!canAdvance}
                            onClick={() => canAdvance && handleAdvanceStatus(asg, step)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              idx === currentStep
                                ? "border border-sky-400 bg-sky-500/20 text-sky-200"
                                : done
                                ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                : "border border-cmd-border bg-cmd-panel text-slate-200 hover:border-sky-400 hover:text-sky-300"
                            }`}
                          >
                            {idx + 1}. {step}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-xs text-slate-400">Resolution Time (min):</label>
                      <input
                        type="number"
                        min="1"
                        step="0.5"
                        value={resolutionMinutes[asg.assignment_id] ?? "25"}
                        onChange={(e) =>
                          setResolutionMinutes((prev) => ({ ...prev, [asg.assignment_id]: e.target.value }))
                        }
                        className="w-24 rounded-lg border border-cmd-border bg-cmd-panel px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleAdvanceStatus(asg, "Resolved")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        4. Mark Resolved
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Resolved Assignment History */}
        {showHistory && (
          <div className="mt-5 overflow-x-auto border-t border-cmd-border pt-4">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 uppercase">
                <tr>
                  <th className="py-2 pr-3">Assignment</th>
                  <th className="py-2 pr-3">Incident</th>
                  <th className="py-2 pr-3">Team</th>
                  <th className="py-2 pr-3">Resolution Time</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cmd-border/50 text-slate-300">
                {resolvedAssignments.map((a) => (
                  <tr key={a.assignment_id}>
                    <td className="py-2 pr-3 font-mono text-sky-300">{a.assignment_id}</td>
                    <td className="py-2 pr-3">
                      <span className="font-mono">{a.incident_id}</span> · {a.incident_type} ({a.location})
                    </td>
                    <td className="py-2 pr-3 font-mono">{a.team_id}</td>
                    <td className="py-2 pr-3 font-mono text-emerald-400">{a.resolution_time} min</td>
                    <td className="py-2 text-slate-400">{a.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

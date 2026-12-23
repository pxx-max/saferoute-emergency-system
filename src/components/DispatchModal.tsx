"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck, Siren, X } from "lucide-react";
import { apiFetch, AVAILABILITY_STYLES, SEVERITY_STYLES } from "@/lib/api";
import type { AvailabilityCheck, Incident, ResponseTeam } from "@/lib/types";

interface DispatchModalProps {
  open: boolean;
  preselectedIncident: Incident | null;
  preselectedTeam: ResponseTeam | null;
  incidents: Incident[];
  teams: ResponseTeam[];
  onClose: () => void;
  onDispatched: () => Promise<void>;
  onNotify: (type: "success" | "error", message: string) => void;
}

export default function DispatchModal({
  open,
  preselectedIncident,
  preselectedTeam,
  incidents,
  teams,
  onClose,
  onDispatched,
  onNotify,
}: DispatchModalProps) {
  const dispatchableIncidents = incidents.filter((i) => i.status === "Unresolved");
  const [incidentId, setIncidentId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [notes, setNotes] = useState("");
  const [availabilityCheck, setAvailabilityCheck] = useState<AvailabilityCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setNotes("");
    const defaultInc =
      preselectedIncident?.incident_id ||
      dispatchableIncidents[0]?.incident_id ||
      "";
    const defaultTeam =
      preselectedTeam?.team_id ||
      teams.find((t) => t.availability === "Available")?.team_id ||
      teams[0]?.team_id ||
      "";
    setIncidentId(defaultInc);
    setTeamId(defaultTeam);
  }, [open, preselectedIncident, preselectedTeam]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live explicit backend availability verification whenever selected team changes
  useEffect(() => {
    if (!open || !teamId) {
      setAvailabilityCheck(null);
      return;
    }
    let cancelled = false;
    setChecking(true);
    apiFetch<AvailabilityCheck>(`/api/teams/${teamId}/availability`)
      .then((res) => {
        if (!cancelled) setAvailabilityCheck(res);
      })
      .catch(() => {
        if (!cancelled) setAvailabilityCheck(null);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, teamId]);

  if (!open) return null;

  const selectedTeam = teams.find((t) => t.team_id === teamId);
  const isBlocked = selectedTeam ? selectedTeam.availability !== "Available" : true;

  async function handleDispatch(e: React.FormEvent) {
    e.preventDefault();
    if (!incidentId || !teamId || isBlocked) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiFetch("/api/assignments", {
        method: "POST",
        body: JSON.stringify({
          incident_id: incidentId,
          team_id: teamId,
          notes: notes.trim(),
        }),
      });
      onNotify("success", `Dispatched ${teamId} to ${incidentId}`);
      await onDispatched();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Dispatch blocked";
      setErrorMsg(msg);
      onNotify("error", msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleDispatch}
        className="w-full max-w-xl rounded-2xl border border-cmd-border bg-cmd-panel p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between border-b border-cmd-border pb-3">
          <div className="flex items-center gap-2">
            <Siren className="h-5 w-5 text-sky-400" />
            <div>
              <h3 className="text-base font-semibold text-white">Tactical Team Dispatch</h3>
              <p className="text-xs text-slate-400">
                Verifies live availability via <code className="text-sky-300">/api/teams/:id/availability</code> before
                assignment.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-cmd-card hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Select Unresolved Incident */}
        <div>
          <label className="block text-xs font-medium text-slate-300">Target Unresolved Incident *</label>
          {dispatchableIncidents.length === 0 ? (
            <div className="mt-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              No unresolved incidents waiting for dispatch. Register a new incident first.
            </div>
          ) : (
            <select
              value={incidentId}
              onChange={(e) => setIncidentId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
              required
            >
              {dispatchableIncidents.map((inc) => (
                <option key={inc.incident_id} value={inc.incident_id}>
                  {inc.incident_id} — [{inc.severity}] {inc.incident_type} @ {inc.location}
                </option>
              ))}
            </select>
          )}
          {incidentId && (() => {
            const inc = incidents.find((i) => i.incident_id === incidentId);
            if (!inc) return null;
            return (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className={`rounded px-2 py-0.5 font-semibold ${SEVERITY_STYLES[inc.severity].badge}`}>
                  {inc.severity}
                </span>
                <span>{inc.description || "No additional field notes"}</span>
              </div>
            );
          })()}
        </div>

        {/* Select Team (strictly showing availability state and blocking unavailable choices) */}
        <div>
          <label className="block text-xs font-medium text-slate-300">
            Select Emergency Response Team * (Unavailable teams are locked)
          </label>
          <div className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1">
            {teams.map((t) => {
              const available = t.availability === "Available";
              const selected = t.team_id === teamId;
              return (
                <button
                  key={t.team_id}
                  type="button"
                  onClick={() => setTeamId(t.team_id)}
                  className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition ${
                    selected
                      ? available
                        ? "border-sky-400 bg-sky-500/15"
                        : "border-red-500/60 bg-red-500/10"
                      : available
                      ? "border-cmd-border bg-cmd-card/85 hover:bg-cmd-elevated"
                      : "border-cmd-border/60 bg-cmd-card/40 opacity-65"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-sky-300">{t.team_id}</span>
                      <span className="text-sm font-semibold text-white">{t.name}</span>
                      {!available && <Lock className="h-3.5 w-3.5 text-red-400" />}
                    </div>
                    <div className="text-xs text-slate-400">
                      {t.specialization} · Base: {t.base_location}
                    </div>
                  </div>
                  <span className={`rounded px-2.5 py-0.5 text-xs font-semibold ${AVAILABILITY_STYLES[t.availability]}`}>
                    {t.availability}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Availability Verification Banner */}
        {availabilityCheck && (
          <div
            className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
              availabilityCheck.can_dispatch
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : "border-red-500/50 bg-red-500/15 text-red-200"
            }`}
          >
            {availabilityCheck.can_dispatch ? (
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            )}
            <div>
              <div className="font-semibold">
                {checking
                  ? "Checking live team availability..."
                  : availabilityCheck.can_dispatch
                  ? `Verified: ${availabilityCheck.team_id} is Available for immediate dispatch`
                  : `Dispatch Blocked: ${availabilityCheck.team_id} is ${availabilityCheck.availability}`}
              </div>
              <div className="opacity-90">{availabilityCheck.reason}</div>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-300">Dispatch Instructions / Notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Route guidance, equipment instructions, hospital handover..."
            className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
          />
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-red-500/50 bg-red-500/15 p-3 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-cmd-border bg-cmd-card px-4 py-2 text-xs font-medium text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || isBlocked || !incidentId || dispatchableIncidents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            {isBlocked ? (
              <>
                <Lock className="h-3.5 w-3.5" />
                Team Unavailable
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {submitting ? "Dispatching..." : "Confirm Dispatch"}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

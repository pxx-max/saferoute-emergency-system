"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Edit3,
  Filter,
  PlusCircle,
  Search,
  Siren,
  X,
} from "lucide-react";
import {
  apiFetch,
  DATE_RE,
  INCIDENT_ID_RE,
  SEVERITY_STYLES,
  STATUS_STYLES,
  TIME_RE,
} from "@/lib/api";
import type { Incident, IncidentStatus, Severity, SystemMeta } from "@/lib/types";

interface IncidentsTabProps {
  incidents: Incident[];
  meta: SystemMeta;
  initialSeverityFilter?: Severity | "All";
  onRefresh: () => Promise<void>;
  onOpenDispatch: (incident: Incident) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}

const SEVERITIES: Severity[] = ["Critical", "High", "Medium", "Low"];

export default function IncidentsTab({
  incidents,
  meta,
  initialSeverityFilter = "All",
  onRefresh,
  onOpenDispatch,
  onNotify,
}: IncidentsTabProps) {
  const today = new Date().toISOString().slice(0, 10);
  const nowHm = new Date().toTimeString().slice(0, 5);

  // Filter & Search state
  const [query, setQuery] = useState("");
  const [searchField, setSearchField] = useState<"all" | "id" | "type">("all");
  const [useRegex, setUseRegex] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<Severity | "All">(initialSeverityFilter);
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | "All">("All");
  const [areaFilter, setAreaFilter] = useState<string>("All");
  const [unresolvedOnly, setUnresolvedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"date" | "severity" | "incident_id" | "location">("date");
  const [sortDesc, setSortDesc] = useState(true);

  React.useEffect(() => {
    setSeverityFilter(initialSeverityFilter);
  }, [initialSeverityFilter]);

  // Register Incident Form state
  const [showRegister, setShowRegister] = useState(false);
  const [customId, setCustomId] = useState("");
  const [incType, setIncType] = useState("Fire");
  const [customType, setCustomType] = useState("");
  const [location, setLocation] = useState("Electronic City");
  const [customLocation, setCustomLocation] = useState("");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState(nowHm);
  const [severity, setSeverity] = useState<Severity>("High");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Edit Modal state
  const [editing, setEditing] = useState<Incident | null>(null);
  const [editForm, setEditForm] = useState<{
    incident_type: string;
    location: string;
    date: string;
    time: string;
    severity: Severity;
    status: IncidentStatus;
    description: string;
    resolution_time: string;
  } | null>(null);

  // Live validation for Register form
  const formErrors = useMemo(() => {
    const errs: string[] = [];
    if (customId.trim() && !INCIDENT_ID_RE.test(customId.trim())) {
      errs.push("Incident ID must match INC-XXX (3+ digits, e.g. INC-019) or be left blank for auto-ID.");
    }
    const chosenType = incType === "__custom__" ? customType.trim() : incType;
    if (chosenType.length < 2) errs.push("Incident Type must be at least 2 characters.");
    const chosenLoc = location === "__custom__" ? customLocation.trim() : location;
    if (chosenLoc.length < 2) errs.push("Location must be at least 2 characters.");
    if (!DATE_RE.test(date)) errs.push("Date must be YYYY-MM-DD.");
    if (!TIME_RE.test(time)) errs.push("Time must be 24-hour HH:MM.");
    return errs;
  }, [customId, incType, customType, location, customLocation, date, time]);

  // Severity counts for pills
  const severityCounts = useMemo(() => {
    const counts: Record<Severity, number> = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    for (const inc of incidents) counts[inc.severity] = (counts[inc.severity] || 0) + 1;
    return counts;
  }, [incidents]);

  // Client-side search (case-insensitive + regex-capable) & sort
  const filteredIncidents = useMemo(() => {
    let pattern: RegExp | null = null;
    if (query.trim()) {
      try {
        pattern = useRegex
          ? new RegExp(query.trim(), "i")
          : new RegExp(query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      } catch {
        pattern = new RegExp(query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      }
    }

    const sevRank: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };

    return incidents
      .filter((inc) => {
        if (unresolvedOnly && inc.status === "Resolved") return false;
        if (severityFilter !== "All" && inc.severity !== severityFilter) return false;
        if (statusFilter !== "All" && inc.status !== statusFilter) return false;
        if (areaFilter !== "All" && inc.location !== areaFilter) return false;
        if (pattern) {
          if (searchField === "id") return pattern.test(inc.incident_id);
          if (searchField === "type") return pattern.test(inc.incident_type);
          return (
            pattern.test(inc.incident_id) ||
            pattern.test(inc.incident_type) ||
            pattern.test(inc.location) ||
            pattern.test(inc.description)
          );
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === "severity") {
          cmp = sevRank[a.severity] - sevRank[b.severity];
        } else if (sortBy === "date") {
          cmp = `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
        } else {
          cmp = a[sortBy].localeCompare(b[sortBy]);
        }
        return sortDesc ? -cmp : cmp;
      });
  }, [incidents, query, searchField, useRegex, unresolvedOnly, severityFilter, statusFilter, areaFilter, sortBy, sortDesc]);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (formErrors.length > 0) return;
    setSubmitting(true);
    try {
      const payload = {
        incident_id: customId.trim() ? customId.trim().toUpperCase() : undefined,
        incident_type: incType === "__custom__" ? customType.trim() : incType,
        location: location === "__custom__" ? customLocation.trim() : location,
        date,
        time,
        severity,
        description: description.trim(),
      };
      const created = await apiFetch<Incident>("/api/incidents", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      onNotify("success", `Registered ${created.incident_id} (${created.incident_type} @ ${created.location})`);
      setCustomId("");
      setDescription("");
      setShowRegister(false);
      await onRefresh();
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Failed to register incident");
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(inc: Incident) {
    setEditing(inc);
    setEditForm({
      incident_type: inc.incident_type,
      location: inc.location,
      date: inc.date,
      time: inc.time,
      severity: inc.severity,
      status: inc.status,
      description: inc.description,
      resolution_time: inc.resolution_time !== null ? String(inc.resolution_time) : "",
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editForm) return;
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        incident_type: editForm.incident_type,
        location: editForm.location,
        date: editForm.date,
        time: editForm.time,
        severity: editForm.severity,
        status: editForm.status,
        description: editForm.description,
      };
      if (editForm.resolution_time.trim() !== "") {
        payload.resolution_time = Number(editForm.resolution_time);
      }
      const updated = await apiFetch<Incident>(`/api/incidents/${editing.incident_id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      onNotify("success", `Updated ${updated.incident_id}`);
      setEditing(null);
      setEditForm(null);
      await onRefresh();
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Failed to update incident");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Register Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cmd-border bg-cmd-panel/90 p-4">
        <div>
          <h2 className="text-base font-semibold text-white">Incident Registry &amp; Tactical Search</h2>
          <p className="text-xs text-slate-400">
            Showing <span className="font-mono text-sky-300">{filteredIncidents.length}</span> of{" "}
            <span className="font-mono text-slate-200">{incidents.length}</span> incidents · Next auto-ID:{" "}
            <code className="text-sky-300">{meta.next_incident_id}</code>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setUnresolvedOnly((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
              unresolvedOnly
                ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                : "border-cmd-border bg-cmd-card text-slate-300 hover:bg-cmd-elevated"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${unresolvedOnly ? "bg-rose-400 animate-ping" : "bg-slate-500"}`} />
            Unresolved Only ({incidents.filter((i) => i.status !== "Resolved").length})
          </button>

          <button
            type="button"
            onClick={() => setShowRegister((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            <PlusCircle className="h-4 w-4" />
            {showRegister ? "Close Form" : "Register Incident"}
          </button>
        </div>
      </div>

      {/* Collapsible Register Incident Form */}
      {showRegister && (
        <form
          onSubmit={handleRegister}
          className="rounded-xl border border-sky-500/40 bg-cmd-panel/95 p-5 shadow-xl space-y-4"
        >
          <div className="flex items-center justify-between border-b border-cmd-border pb-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-sky-300">
              Register New Emergency Incident
            </h3>
            <span className="font-mono text-xs text-slate-400">
              Leave ID blank to auto-assign {meta.next_incident_id}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-300">Incident ID (optional)</label>
              <input
                type="text"
                value={customId}
                onChange={(e) => setCustomId(e.target.value)}
                placeholder={meta.next_incident_id}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 font-mono text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">Incident Type *</label>
              <select
                value={incType}
                onChange={(e) => setIncType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
              >
                {meta.incident_types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                <option value="__custom__">+ Custom Type...</option>
              </select>
              {incType === "__custom__" && (
                <input
                  type="text"
                  value={customType}
                  onChange={(e) => setCustomType(e.target.value)}
                  placeholder="Enter incident type"
                  className="mt-2 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-1.5 text-sm text-white"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">Location (Area / Zone) *</label>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
              >
                {meta.areas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
                <option value="__custom__">+ Custom Area...</option>
              </select>
              {location === "__custom__" && (
                <input
                  type="text"
                  value={customLocation}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder="Enter Bengaluru area"
                  className="mt-2 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-1.5 text-sm text-white"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">Severity *</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as Severity)}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">Date (YYYY-MM-DD) *</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 font-mono text-sm text-white focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">Time (HH:MM) *</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 font-mono text-sm text-white focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300">Field Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Landmark, casualties, hazards, caller details..."
                className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          {formErrors.length > 0 && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {formErrors.map((err) => (
                <div key={err} className="flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowRegister(false)}
              className="rounded-lg border border-cmd-border bg-cmd-card px-4 py-2 text-xs font-medium text-slate-300 hover:bg-cmd-elevated"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || formErrors.length > 0}
              className="rounded-lg bg-sky-500 px-5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-40"
            >
              {submitting ? "Registering..." : "Submit Incident"}
            </button>
          </div>
        </form>
      )}

      {/* Search Bar & Severity Filter Pills */}
      <div className="space-y-3 rounded-xl border border-cmd-border bg-cmd-panel/90 p-4">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="relative lg:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by Incident ID (e.g. INC-00[1-5]) or Type (e.g. fire|flood)..."
              className="w-full rounded-lg border border-cmd-border bg-cmd-card py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:col-span-7">
            <select
              value={searchField}
              onChange={(e) => setSearchField(e.target.value as "all" | "id" | "type")}
              className="rounded-lg border border-cmd-border bg-cmd-card px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="all">Field: ID + Type + Area</option>
              <option value="id">Field: Incident ID</option>
              <option value="type">Field: Incident Type</option>
            </select>

            <button
              type="button"
              onClick={() => setUseRegex((v) => !v)}
              className={`rounded-lg border px-2.5 py-2 font-mono text-xs transition ${
                useRegex
                  ? "border-sky-500/50 bg-sky-500/15 text-sky-300"
                  : "border-cmd-border bg-cmd-card text-slate-400"
              }`}
              title="Enable Python/JS regular expression search"
            >
              .* Regex {useRegex ? "ON" : "OFF"}
            </button>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as IncidentStatus | "All")}
              className="rounded-lg border border-cmd-border bg-cmd-card px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="All">All Statuses</option>
              {meta.incident_statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="rounded-lg border border-cmd-border bg-cmd-card px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="All">All Areas</option>
              {meta.areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <select
              value={`${sortBy}:${sortDesc ? "desc" : "asc"}`}
              onChange={(e) => {
                const [field, dir] = e.target.value.split(":");
                setSortBy(field as "date" | "severity" | "incident_id" | "location");
                setSortDesc(dir === "desc");
              }}
              className="rounded-lg border border-cmd-border bg-cmd-card px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="date:desc">Newest First</option>
              <option value="date:asc">Oldest First</option>
              <option value="severity:asc">Highest Severity</option>
              <option value="incident_id:desc">ID (High → Low)</option>
              <option value="location:asc">Area (A → Z)</option>
            </select>
          </div>
        </div>

        {/* Severity Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <Filter className="h-3.5 w-3.5" /> Severity:
          </span>
          <button
            type="button"
            onClick={() => setSeverityFilter("All")}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              severityFilter === "All"
                ? "bg-sky-500 text-slate-950 font-semibold"
                : "border border-cmd-border bg-cmd-card text-slate-300 hover:bg-cmd-elevated"
            }`}
          >
            All ({incidents.length})
          </button>
          {SEVERITIES.map((sev) => {
            const active = severityFilter === sev;
            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(active ? "All" : sev)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? `${SEVERITY_STYLES[sev].bar} text-slate-950`
                    : `${SEVERITY_STYLES[sev].badge} hover:brightness-125`
                }`}
              >
                {sev} ({severityCounts[sev]})
              </button>
            );
          })}
        </div>
      </div>

      {/* Incidents Table */}
      <div className="overflow-hidden rounded-xl border border-cmd-border bg-cmd-panel/90 shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-cmd-border bg-cmd-card/90 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Team / Res.</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cmd-border/60">
              {filteredIncidents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-400">
                    No incidents match the current filters.
                  </td>
                </tr>
              ) : (
                filteredIncidents.map((inc) => (
                  <tr key={inc.incident_id} className="transition hover:bg-cmd-card/65">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-sky-300">{inc.incident_id}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{inc.incident_type}</div>
                      {inc.description && (
                        <div className="max-w-xs truncate text-xs text-slate-400" title={inc.description}>
                          {inc.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-200">{inc.location}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {inc.date} <span className="text-slate-500">{inc.time}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded px-2.5 py-0.5 text-xs font-semibold ${SEVERITY_STYLES[inc.severity].badge}`}>
                        {inc.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[inc.status]}`}>
                        {inc.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {inc.assigned_team || "—"}
                      {inc.resolution_time !== null && (
                        <span className="ml-1.5 text-emerald-400">({inc.resolution_time}m)</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {inc.status === "Unresolved" && (
                          <button
                            type="button"
                            onClick={() => onOpenDispatch(inc)}
                            className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 border border-sky-500/40 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-500/30"
                          >
                            <Siren className="h-3.5 w-3.5" />
                            Assign Team
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(inc)}
                          className="inline-flex items-center gap-1 rounded-md border border-cmd-border bg-cmd-card px-2.5 py-1 text-xs text-slate-300 hover:bg-cmd-elevated"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inline Edit / Update Incident Modal */}
      {editing && editForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-2xl border border-cmd-border bg-cmd-panel p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-cmd-border pb-3">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Update Incident <span className="font-mono text-sky-300">{editing.incident_id}</span>
                </h3>
                <p className="text-xs text-slate-400">Modify classification, zone, severity, status, or notes.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-cmd-card hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-slate-300">Incident Type</label>
                <input
                  type="text"
                  value={editForm.incident_type}
                  onChange={(e) => setEditForm({ ...editForm, incident_type: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300">Location</label>
                <input
                  type="text"
                  value={editForm.location}
                  onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300">Date (YYYY-MM-DD)</label>
                <input
                  type="date"
                  value={editForm.date}
                  onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 font-mono text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300">Time (HH:MM)</label>
                <input
                  type="time"
                  value={editForm.time}
                  onChange={(e) => setEditForm({ ...editForm, time: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 font-mono text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300">Severity</label>
                <select
                  value={editForm.severity}
                  onChange={(e) => setEditForm({ ...editForm, severity: e.target.value as Severity })}
                  className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white"
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300">Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value as IncidentStatus })}
                  className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white"
                >
                  {meta.incident_statuses.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              {editForm.status === "Resolved" && (
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-300">Resolution Time (minutes)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    value={editForm.resolution_time}
                    onChange={(e) => setEditForm({ ...editForm, resolution_time: e.target.value })}
                    placeholder="e.g. 25"
                    className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 font-mono text-sm text-white"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300">Description</label>
                <textarea
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-cmd-border bg-cmd-card px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-cmd-border bg-cmd-card px-4 py-2 text-xs font-medium text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-sky-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

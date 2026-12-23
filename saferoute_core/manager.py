"""Core business logic: the :class:`EmergencyManager` façade.

Data-structure choices (deliberate and visible):

* ``dict``  - ``self.incidents`` / ``self.teams`` map ID -> object for O(1) lookup.
* ``list``  - ``self.assignments`` keeps dispatch history in chronological order.
* ``tuple`` - immutable enums (:data:`SEVERITY_LEVELS`, :data:`RESPONSE_STATUSES`, ...),
  ``(lat, lon)`` coordinates and ``(label, count)`` summary pairs.
* ``set``   - unique areas, incident types and specializations.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Iterable, Optional

from . import analytics
from .constants import (
    AREA_COORDINATES,
    INCIDENT_STATUSES,
    INCIDENT_TYPES,
    OPEN_STATUSES,
    RESPONSE_STATUSES,
    SEVERITY_LEVELS,
    SPECIALIZATIONS,
    TEAM_AVAILABILITY,
)
from .models import Assignment, Incident, ResponseTeam
from .storage import DataStore
from .utils import audit_log, make_id_generator, require_available_team, stream_unresolved_incidents
from .validators import regex_search, validate_incident_id, validate_team_id

__all__ = ["EmergencyManager", "NotFoundError", "SEVERITY_LEVELS", "INCIDENT_STATUSES", "RESPONSE_STATUSES"]

INCIDENT_EDITABLE: tuple[str, ...] = ("incident_type", "location", "date", "time", "severity", "status", "description")
TEAM_EDITABLE: tuple[str, ...] = ("name", "specialization", "availability", "base_location")
SORTABLE_FIELDS: tuple[str, ...] = ("incident_id", "incident_type", "location", "date", "severity", "status")


class NotFoundError(LookupError):
    """Raised when an incident, team or assignment ID does not exist (HTTP 404)."""


class EmergencyManager:
    """In-memory registry of incidents, teams and assignments backed by :class:`DataStore`.

    Parameters
    ----------
    store:
        Persistence backend. Defaults to ``DataStore()`` (``./data`` locally,
        ``/tmp/saferoute_data`` on Vercel).
    autosave:
        Persist to CSV/JSON automatically after every mutation.
    """

    def __init__(self, store: Optional[DataStore] = None, autosave: bool = True) -> None:
        self.store = store or DataStore()
        self.autosave = autosave
        self.incidents: dict[str, Incident] = {}
        self.teams: dict[str, ResponseTeam] = {}
        self.assignments: list[Assignment] = []
        self._next_incident_id = make_id_generator("INC", start=1, width=3)
        self._next_team_id = make_id_generator("TEAM", start=1, width=2)
        self._next_assignment_id = make_id_generator("ASN", start=1, width=3)
        self.load()

    # ================================================================ persistence
    def _hydrate(
        self,
        incident_rows: Iterable[dict[str, Any]],
        team_rows: Iterable[dict[str, Any]],
        assignment_rows: Iterable[dict[str, Any]],
    ) -> None:
        """Build fresh object graphs from raw rows (all-or-nothing)."""
        incidents = {inc.incident_id: inc for inc in map(Incident.from_dict, incident_rows)}
        teams = {team.team_id: team for team in map(ResponseTeam.from_dict, team_rows)}
        assignments = [Assignment.from_dict(row) for row in assignment_rows]
        self.incidents, self.teams, self.assignments = incidents, teams, assignments
        self._next_incident_id.sync(self.incidents)
        self._next_team_id.sync(self.teams)
        self._next_assignment_id.sync(a.assignment_id for a in self.assignments)

    def load(self) -> dict[str, int]:
        """Load previous records from disk (``incidents.csv``, ``teams.json``, ``assignments.json``)."""
        self._hydrate(self.store.load_incidents(), self.store.load_teams(), self.store.load_assignments())
        return self.counts()

    def save(self) -> dict[str, str]:
        """Persist everything: incidents via ``csv.DictWriter``; teams/assignments via ``json.dump``."""
        return {
            "incidents": str(self.store.save_incidents(self.incident_dicts())),
            "teams": str(self.store.save_teams(t.to_dict() for t in self.teams.values())),
            "assignments": str(self.store.save_assignments(a.to_dict() for a in self.assignments)),
        }

    def _persist(self) -> None:
        if self.autosave:
            self.save()

    @audit_log
    def import_records(
        self,
        incidents_csv: Optional[str] = None,
        teams_json: Optional[str] = None,
        assignments_json: Optional[str] = None,
    ) -> dict[str, int]:
        """Restore state from uploaded file contents. Omitted files keep current data."""
        if not any((incidents_csv, teams_json, assignments_json)):
            raise ValueError("Provide at least one file: incidents CSV, teams JSON or assignments JSON")
        incident_rows = self.store.parse_incidents_csv(incidents_csv) if incidents_csv else self.incident_dicts()
        team_rows = self.store.parse_json_list(teams_json, "teams") if teams_json else [t.to_dict() for t in self.teams.values()]
        assignment_rows = (
            self.store.parse_json_list(assignments_json, "assignments") if assignments_json else [a.to_dict() for a in self.assignments]
        )
        self._hydrate(incident_rows, team_rows, assignment_rows)
        self._persist()
        return self.counts()

    @audit_log
    def reset(self) -> dict[str, int]:
        """Restore the pristine seed dataset."""
        self.store.reset_to_seed()
        if self.store.data_dir.resolve() == self.store.seed_dir.resolve():
            return self.load()  # local dev: the seed files *are* the working files
        return self.load()

    def counts(self) -> dict[str, int]:
        return {"incidents": len(self.incidents), "teams": len(self.teams), "assignments": len(self.assignments)}

    # ============================================================== lookups
    def get_incident(self, incident_id: str) -> Incident:
        key = str(incident_id).strip().upper()
        if key not in self.incidents:
            raise NotFoundError(f"Incident '{key}' not found")
        return self.incidents[key]

    def get_team(self, team_id: str) -> ResponseTeam:
        key = str(team_id).strip().upper()
        if key not in self.teams:
            raise NotFoundError(f"Team '{key}' not found")
        return self.teams[key]

    def get_assignment(self, assignment_id: str) -> Assignment:
        key = str(assignment_id).strip().upper()
        match = next((a for a in self.assignments if a.assignment_id == key), None)
        if match is None:
            raise NotFoundError(f"Assignment '{key}' not found")
        return match

    def active_assignment_for(self, incident_id: str) -> Optional[Assignment]:
        return next((a for a in reversed(self.assignments) if a.incident_id == incident_id and a.is_active), None)

    # ----------------------------------------------------------- sets / tuples
    @property
    def areas(self) -> set[str]:
        """Unique incident locations (``set``)."""
        return {inc.location for inc in self.incidents.values()}

    @property
    def incident_types(self) -> set[str]:
        """Unique incident types (``set``)."""
        return {inc.incident_type for inc in self.incidents.values()}

    @property
    def specializations(self) -> set[str]:
        """Unique team specializations (``set``)."""
        return {team.specialization for team in self.teams.values()}

    def area_coordinates(self) -> dict[str, tuple[float, float]]:
        """Known ``(lat, lon)`` tuple for every area that has incidents."""
        return {area: AREA_COORDINATES[area] for area in sorted(self.areas) if area in AREA_COORDINATES}

    def severity_summary(self) -> tuple[tuple[str, int], ...]:
        """Immutable ``(severity, count)`` pairs in priority order."""
        return tuple((level, sum(1 for i in self.incidents.values() if i.severity == level)) for level in SEVERITY_LEVELS)

    def metadata(self) -> dict[str, Any]:
        return {
            "severity_levels": list(SEVERITY_LEVELS),
            "incident_statuses": list(INCIDENT_STATUSES),
            "response_statuses": list(RESPONSE_STATUSES),
            "team_availability": list(TEAM_AVAILABILITY),
            "incident_types": sorted(set(INCIDENT_TYPES) | self.incident_types),
            "specializations": sorted(set(SPECIALIZATIONS) | self.specializations),
            "areas": sorted(set(AREA_COORDINATES) | self.areas),
            "area_coordinates": {k: list(v) for k, v in AREA_COORDINATES.items()},
            "next_incident_id": self._next_incident_id.peek(),
            "next_team_id": self._next_team_id.peek(),
            "data_dir": str(self.store.data_dir),
        }

    # ===================================================== Module A: incidents
    def incident_dicts(self) -> list[dict[str, Any]]:
        return [inc.to_dict() for inc in self.incidents.values()]

    @audit_log
    def register_incident(self, data: dict[str, Any]) -> Incident:
        """Register a new incident. ``incident_id`` is auto-generated when omitted."""
        payload = dict(data)
        raw_id = str(payload.pop("incident_id", "") or "").strip()
        incident_id = validate_incident_id(raw_id) if raw_id else self._next_incident_id()
        if incident_id in self.incidents:
            raise ValueError(f"Incident ID '{incident_id}' already exists")
        now = datetime.now()
        payload.setdefault("date", now.strftime("%Y-%m-%d"))
        payload.setdefault("time", now.strftime("%H:%M"))
        payload["date"] = payload["date"] or now.strftime("%Y-%m-%d")
        payload["time"] = payload["time"] or now.strftime("%H:%M")
        status = payload.get("status") or "Unresolved"
        if status not in ("Unresolved", "Resolved"):
            raise ValueError("New incidents must start as 'Unresolved' (dispatch a team to change status)")
        incident = Incident(
            incident_id=incident_id,
            incident_type=payload.get("incident_type", ""),
            location=payload.get("location", ""),
            date=payload["date"],
            time=payload["time"],
            severity=payload.get("severity", ""),
            status=status,
            description=payload.get("description", ""),
            resolution_time=payload.get("resolution_time"),
        )
        self.incidents[incident.incident_id] = incident
        self._next_incident_id.sync(self.incidents)
        self._persist()
        return incident

    def list_incidents(
        self,
        severity: Optional[str] = None,
        status: Optional[str] = None,
        location: Optional[str] = None,
        unresolved_only: bool = False,
        query: Optional[str] = None,
        field: str = "all",
        use_regex: bool = True,
        sort_by: str = "date",
        descending: bool = True,
    ) -> list[Incident]:
        """Filter, search and sort incidents (all filters optional and combinable)."""
        results: Iterable[Incident] = self.incidents.values()
        if query:
            results = self.search_incidents(query, field=field, use_regex=use_regex)
        if unresolved_only:
            results = analytics.unresolved_incidents(results)
        if severity:
            results = [i for i in results if i.severity.lower() == severity.lower()]
        if status:
            results = [i for i in results if i.status.lower() == status.lower()]
        if location:
            results = [i for i in results if i.location.lower() == location.lower()]
        sort_by = sort_by if sort_by in SORTABLE_FIELDS else "date"
        if sort_by == "severity":
            key = lambda i: (i.severity_rank, i.timestamp)  # noqa: E731
            return sorted(results, key=key, reverse=not descending)
        if sort_by == "date":
            return sorted(results, key=lambda i: (i.timestamp, i.incident_id), reverse=descending)
        return sorted(results, key=lambda i: str(getattr(i, sort_by)).lower(), reverse=descending)

    def search_incidents(self, query: str, field: str = "all", use_regex: bool = True) -> list[Incident]:
        """Case-insensitive (regex-capable) search by Incident ID and/or Incident Type."""
        selectors = {
            "id": lambda i: (i.incident_id,),
            "type": lambda i: (i.incident_type,),
            "all": lambda i: (i.incident_id, i.incident_type, i.location, i.description),
        }
        pick = selectors.get(field, selectors["all"])
        return [inc for inc in self.incidents.values() if regex_search(query, *pick(inc), use_regex=use_regex)]

    @audit_log
    def update_incident(self, incident_id: str, updates: dict[str, Any]) -> Incident:
        """Edit type, location, date/time, severity, description or status.

        Marking an incident ``Resolved`` here also closes any active assignment
        and frees its team (resolution time may be supplied in ``updates``).
        """
        incident = self.get_incident(incident_id)
        unknown = set(updates) - set(INCIDENT_EDITABLE) - {"resolution_time"}
        if unknown:
            raise ValueError(f"Cannot update field(s): {', '.join(sorted(unknown))}")
        # validate on a throw-away copy first so a bad field leaves the record untouched
        candidate = Incident.from_dict({**incident.to_dict(), **{k: v for k, v in updates.items() if v is not None}})
        new_status = candidate.status
        active = self.active_assignment_for(incident.incident_id)
        if new_status in ("Dispatched", "In Progress") and active is None and incident.status != new_status:
            raise ValueError(f"Cannot set status '{new_status}' without dispatching a team - use Assign Team")
        for name in INCIDENT_EDITABLE:
            if name in updates and updates[name] is not None and name != "status":
                setattr(incident, name, getattr(candidate, name))
        if new_status == "Resolved" and incident.status != "Resolved":
            minutes = updates.get("resolution_time")
            if active is not None:
                self._resolve_assignment(active, minutes)
            else:
                incident.status = "Resolved"
                incident.resolution_time = minutes
        elif new_status == "Unresolved" and incident.status != "Unresolved":
            if active is not None:
                raise ValueError("Incident has an active dispatch; advance the response status instead")
            incident.status = "Unresolved"
            incident.resolution_time = None
        elif new_status != incident.status:
            incident.status = new_status
        elif "resolution_time" in updates and updates["resolution_time"] is not None and incident.status == "Resolved":
            incident.resolution_time = updates["resolution_time"]
        self._persist()
        return incident

    def categorize_by_severity(self) -> dict[str, list[Incident]]:
        """``{severity: [incidents...]}`` for every level (dict comprehension)."""
        return analytics.categorize_by_severity(self.incidents.values())

    def unresolved_incidents(self) -> list[Incident]:
        """Open incidents ordered by priority (consumes the generator)."""
        return list(stream_unresolved_incidents(self.incidents.values()))

    # ========================================================= Module B: teams
    def team_dicts(self) -> list[dict[str, Any]]:
        result = []
        for team in self.teams.values():
            row = team.to_dict()
            active = next((a for a in reversed(self.assignments) if a.team_id == team.team_id and a.is_active), None)
            row["active_assignment"] = active.to_dict() if active else None
            row["total_assignments"] = sum(1 for a in self.assignments if a.team_id == team.team_id)
            result.append(row)
        return result

    @audit_log
    def register_team(self, data: dict[str, Any]) -> ResponseTeam:
        payload = dict(data)
        raw_id = str(payload.get("team_id") or "").strip()
        team_id = validate_team_id(raw_id) if raw_id else self._next_team_id()
        if team_id in self.teams:
            raise ValueError(f"Team ID '{team_id}' already exists")
        team = ResponseTeam(
            team_id=team_id,
            name=payload.get("name", ""),
            specialization=payload.get("specialization", ""),
            availability=payload.get("availability") or "Available",
            base_location=payload.get("base_location") or "Central Command",
        )
        if team.availability == "Busy":
            raise ValueError("A new team cannot start as 'Busy' - it has no assignment yet")
        self.teams[team.team_id] = team
        self._next_team_id.sync(self.teams)
        self._persist()
        return team

    @audit_log
    def update_team(self, team_id: str, updates: dict[str, Any]) -> ResponseTeam:
        team = self.get_team(team_id)
        unknown = set(updates) - set(TEAM_EDITABLE)
        if unknown:
            raise ValueError(f"Cannot update field(s): {', '.join(sorted(unknown))}")
        busy_with = next((a for a in self.assignments if a.team_id == team.team_id and a.is_active), None)
        new_availability = updates.get("availability")
        if new_availability and busy_with and new_availability.lower() != "busy":
            raise ValueError(f"Team is on active assignment {busy_with.assignment_id}; resolve it first")
        if new_availability and not busy_with and new_availability.lower() == "busy":
            raise ValueError("Availability 'Busy' is set automatically when a team is dispatched")
        snapshot = team.to_dict()
        try:
            for name in TEAM_EDITABLE:
                if updates.get(name) is not None:
                    setattr(team, name, updates[name])
        except ValueError:
            for name in TEAM_EDITABLE:  # roll back partial edits
                setattr(team, name, snapshot[name])
            raise
        self._persist()
        return team

    def check_availability(self, team_id: str) -> dict[str, Any]:
        """Explicit availability verification used before every dispatch."""
        team = self.get_team(team_id)
        active = next((a for a in self.assignments if a.team_id == team.team_id and a.is_active), None)
        reason = {
            "Available": "Team is ready for dispatch",
            "Busy": f"Team is handling {active.incident_id} ({active.response_status})" if active else "Team is busy",
            "Offline": "Team is offline / off-duty",
        }[team.availability]
        return {
            "team_id": team.team_id,
            "name": team.name,
            "availability": team.availability,
            "can_dispatch": team.is_available,
            "reason": reason,
            "active_assignment": active.assignment_id if active else None,
            "checked_at": datetime.now().isoformat(timespec="seconds"),
        }

    @require_available_team
    @audit_log
    def assign_team(self, incident_id: str, team_id: str, notes: str = "") -> Assignment:
        """Dispatch *team_id* to *incident_id*.

        ``@require_available_team`` guarantees the team is ``Available`` (else
        ``ValueError``). Creates an :class:`Assignment`, marks the team ``Busy``
        and the incident ``Dispatched``.
        """
        incident = self.get_incident(incident_id)
        team = self.get_team(team_id)
        if incident.status == "Resolved":
            raise ValueError(f"Incident {incident.incident_id} is already resolved")
        existing = self.active_assignment_for(incident.incident_id)
        if existing is not None:
            raise ValueError(
                f"Incident {incident.incident_id} already has active assignment {existing.assignment_id} (team {existing.team_id})"
            )
        assignment = Assignment(
            assignment_id=self._next_assignment_id(),
            incident_id=incident.incident_id,
            team_id=team.team_id,
            notes=notes,
        )
        self.assignments.append(assignment)
        team.availability = "Busy"
        incident.status = "Dispatched"
        incident.assigned_team = team.team_id
        incident.resolution_time = None
        self._persist()
        return assignment

    def _resolve_assignment(self, assignment: Assignment, minutes: Any) -> None:
        if minutes is None or str(minutes).strip() == "":
            dispatched = datetime.fromisoformat(assignment.dispatched_at)
            minutes = max(1.0, round((datetime.now() - dispatched).total_seconds() / 60, 1))
        assignment.resolution_time = minutes  # validated by the property setter
        if assignment.resolution_time is None or assignment.resolution_time <= 0:
            raise ValueError("Resolution time must be greater than 0 minutes")
        assignment.response_status = "Resolved"
        assignment.resolved_at = datetime.now().isoformat(timespec="seconds")
        incident = self.incidents.get(assignment.incident_id)
        if incident is not None:
            incident.status = "Resolved"
            incident.resolution_time = assignment.resolution_time
            incident.assigned_team = assignment.team_id
        team = self.teams.get(assignment.team_id)
        if team is not None:
            team.availability = "Available"

    @audit_log
    def update_response_status(self, assignment_id: str, response_status: str, resolution_time: Any = None) -> Assignment:
        """Advance ``Dispatched -> En Route -> On-Scene -> Resolved``.

        Steps can be skipped forward but never reversed. Resolving records the
        resolution time (minutes) on both the assignment and the incident and
        frees the team back to ``Available``.
        """
        assignment = self.get_assignment(assignment_id)
        if not assignment.is_active:
            raise ValueError(f"Assignment {assignment.assignment_id} is already resolved")
        target = Assignment.from_dict({**assignment.to_dict(), "response_status": response_status}).response_status
        if RESPONSE_STATUSES.index(target) <= assignment.step:
            raise ValueError(f"Cannot move from '{assignment.response_status}' to '{target}' (workflow only moves forward)")
        if target == "Resolved":
            self._resolve_assignment(assignment, resolution_time)
        else:
            assignment.response_status = target
            incident = self.incidents.get(assignment.incident_id)
            if incident is not None:
                incident.status = "In Progress"
        self._persist()
        return assignment

    def assignment_dicts(self) -> list[dict[str, Any]]:
        """Assignments enriched with incident/team labels (newest first)."""
        rows = []
        for a in reversed(self.assignments):
            row = a.to_dict()
            inc, team = self.incidents.get(a.incident_id), self.teams.get(a.team_id)
            row["incident_type"] = inc.incident_type if inc else None
            row["location"] = inc.location if inc else None
            row["severity"] = inc.severity if inc else None
            row["team_name"] = team.name if team else None
            rows.append(row)
        return rows

    # ===================================================== Module C & D helpers
    def analytics_summary(self) -> dict[str, Any]:
        return analytics.full_summary(list(self.incidents.values()), list(self.teams.values()), self.assignments)

    def area_report(self) -> list[dict[str, Any]]:
        return analytics.area_wise_report(list(self.incidents.values()))

    def performance_report(self) -> dict[str, Any]:
        return analytics.performance_report(list(self.incidents.values()), list(self.teams.values()), self.assignments)

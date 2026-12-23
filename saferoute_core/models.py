"""Object-oriented domain model for SafeRoute.

Class hierarchy (inheritance)::

    Entity                 # base class: id + created_at + to_dict()/from_dict()
    ├── Incident           # an emergency reported by the public
    ├── ResponseTeam       # a dispatchable emergency response unit
    └── Assignment         # the link between an Incident and a ResponseTeam

Encapsulation: every attribute is stored in a "private" ``_field`` and exposed
through ``@property`` getters with validating setters, so an object can never
hold an invalid severity, status, ID or date.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from .constants import OPEN_STATUSES, RESPONSE_STATUSES, SEVERITY_RANK
from .validators import (
    ASSIGNMENT_ID_PATTERN,
    validate_availability,
    validate_date,
    validate_incident_id,
    validate_name,
    validate_response_status,
    validate_severity,
    validate_status,
    validate_team_id,
    validate_time,
)


def _optional_minutes(value: Any) -> Optional[float]:
    """Convert a CSV/JSON value to a non-negative float of minutes, or ``None``."""
    if value is None or (isinstance(value, str) and value.strip() == ""):
        return None
    try:
        minutes = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Resolution time must be a number of minutes, got '{value}'") from exc
    if minutes < 0:
        raise ValueError("Resolution time cannot be negative")
    return round(minutes, 2)


class Entity:
    """Base class for every persisted SafeRoute record.

    Provides a read-only identifier, a creation timestamp and the common
    serialisation protocol (:meth:`to_dict`) that subclasses extend.
    """

    def __init__(self, entity_id: str) -> None:
        self._id = entity_id
        self._created_at = datetime.now().isoformat(timespec="seconds")

    @property
    def id(self) -> str:
        """Unique identifier (read-only once created)."""
        return self._id

    @property
    def created_at(self) -> str:
        """ISO-8601 timestamp of object creation."""
        return self._created_at

    def to_dict(self) -> dict[str, Any]:
        """Serialise to a plain ``dict`` (overridden and extended by subclasses)."""
        return {"id": self._id}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Entity":  # pragma: no cover - abstract
        raise NotImplementedError

    def __eq__(self, other: object) -> bool:
        return isinstance(other, self.__class__) and other.id == self.id

    def __hash__(self) -> int:
        return hash((self.__class__.__name__, self._id))

    def __repr__(self) -> str:
        return f"{self.__class__.__name__}(id={self._id!r})"


class Incident(Entity):
    """An emergency incident (fire, medical, flood, ...)."""

    def __init__(
        self,
        incident_id: str,
        incident_type: str,
        location: str,
        date: str,
        time: str,
        severity: str,
        status: str = "Unresolved",
        description: str = "",
        resolution_time: Any = None,
        assigned_team: Optional[str] = None,
    ) -> None:
        super().__init__(validate_incident_id(incident_id))
        self.incident_type = incident_type
        self.location = location
        self.date = date
        self.time = time
        self.severity = severity
        self.status = status
        self.description = description
        self.resolution_time = resolution_time
        self.assigned_team = assigned_team

    # --- properties with validating setters -------------------------------
    @property
    def incident_id(self) -> str:
        return self._id

    @property
    def incident_type(self) -> str:
        return self._incident_type

    @incident_type.setter
    def incident_type(self, value: str) -> None:
        self._incident_type = validate_name(value, "incident type")

    @property
    def location(self) -> str:
        return self._location

    @location.setter
    def location(self, value: str) -> None:
        self._location = validate_name(value, "location")

    @property
    def date(self) -> str:
        return self._date

    @date.setter
    def date(self, value: str) -> None:
        self._date = validate_date(value)

    @property
    def time(self) -> str:
        return self._time

    @time.setter
    def time(self, value: str) -> None:
        self._time = validate_time(value)

    @property
    def severity(self) -> str:
        return self._severity

    @severity.setter
    def severity(self, value: str) -> None:
        self._severity = validate_severity(value)

    @property
    def status(self) -> str:
        return self._status

    @status.setter
    def status(self, value: str) -> None:
        self._status = validate_status(value)

    @property
    def description(self) -> str:
        return self._description

    @description.setter
    def description(self, value: str) -> None:
        text = str(value or "").strip()
        if len(text) > 500:
            raise ValueError("Description must be 500 characters or fewer")
        self._description = text

    @property
    def resolution_time(self) -> Optional[float]:
        """Minutes taken to resolve the incident (``None`` while open)."""
        return self._resolution_time

    @resolution_time.setter
    def resolution_time(self, value: Any) -> None:
        self._resolution_time = _optional_minutes(value)

    @property
    def assigned_team(self) -> Optional[str]:
        return self._assigned_team

    @assigned_team.setter
    def assigned_team(self, value: Optional[str]) -> None:
        self._assigned_team = validate_team_id(value) if value else None

    # --- derived, read-only properties -------------------------------------
    @property
    def is_open(self) -> bool:
        """``True`` while the incident is not yet resolved."""
        return self._status in OPEN_STATUSES

    @property
    def severity_rank(self) -> int:
        """0 = Critical ... 3 = Low (used for priority sorting)."""
        return SEVERITY_RANK[self._severity]

    @property
    def timestamp(self) -> str:
        return f"{self._date} {self._time}"

    def to_dict(self) -> dict[str, Any]:
        """Serialise using the exact column names of ``incidents.csv``."""
        return {
            "incident_id": self._id,
            "incident_type": self._incident_type,
            "location": self._location,
            "date": self._date,
            "time": self._time,
            "severity": self._severity,
            "status": self._status,
            "description": self._description,
            "resolution_time": self._resolution_time,
            "assigned_team": self._assigned_team,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Incident":
        return cls(
            incident_id=data["incident_id"],
            incident_type=data["incident_type"],
            location=data["location"],
            date=data["date"],
            time=data["time"],
            severity=data["severity"],
            status=data.get("status") or "Unresolved",
            description=data.get("description") or "",
            resolution_time=data.get("resolution_time"),
            assigned_team=data.get("assigned_team") or None,
        )


class ResponseTeam(Entity):
    """A dispatchable emergency response team."""

    def __init__(
        self,
        team_id: str,
        name: str,
        specialization: str,
        availability: str = "Available",
        base_location: str = "Central Command",
    ) -> None:
        super().__init__(validate_team_id(team_id))
        self.name = name
        self.specialization = specialization
        self.availability = availability
        self.base_location = base_location

    @property
    def team_id(self) -> str:
        return self._id

    @property
    def name(self) -> str:
        return self._name

    @name.setter
    def name(self, value: str) -> None:
        self._name = validate_name(value, "team name")

    @property
    def specialization(self) -> str:
        return self._specialization

    @specialization.setter
    def specialization(self, value: str) -> None:
        self._specialization = validate_name(value, "specialization")

    @property
    def availability(self) -> str:
        return self._availability

    @availability.setter
    def availability(self, value: str) -> None:
        self._availability = validate_availability(value)

    @property
    def base_location(self) -> str:
        return self._base_location

    @base_location.setter
    def base_location(self, value: str) -> None:
        self._base_location = validate_name(value or "Central Command", "base location")

    @property
    def is_available(self) -> bool:
        return self._availability == "Available"

    def to_dict(self) -> dict[str, Any]:
        return {
            "team_id": self._id,
            "name": self._name,
            "specialization": self._specialization,
            "availability": self._availability,
            "base_location": self._base_location,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ResponseTeam":
        return cls(
            team_id=data["team_id"],
            name=data["name"],
            specialization=data["specialization"],
            availability=data.get("availability") or "Available",
            base_location=data.get("base_location") or "Central Command",
        )


class Assignment(Entity):
    """Dispatch record linking an :class:`Incident` to a :class:`ResponseTeam`."""

    def __init__(
        self,
        assignment_id: str,
        incident_id: str,
        team_id: str,
        dispatched_at: Optional[str] = None,
        response_status: str = "Dispatched",
        resolution_time: Any = None,
        resolved_at: Optional[str] = None,
        notes: str = "",
    ) -> None:
        cleaned = str(assignment_id).strip().upper()
        if not ASSIGNMENT_ID_PATTERN.match(cleaned):
            raise ValueError(f"Invalid Assignment ID '{cleaned}': expected format ASN-XXX")
        super().__init__(cleaned)
        self._incident_id = validate_incident_id(incident_id)
        self._team_id = validate_team_id(team_id)
        self._dispatched_at = dispatched_at or datetime.now().isoformat(timespec="seconds")
        self.response_status = response_status
        self.resolution_time = resolution_time
        self.resolved_at = resolved_at
        self.notes = notes

    @property
    def assignment_id(self) -> str:
        return self._id

    @property
    def incident_id(self) -> str:
        return self._incident_id

    @property
    def team_id(self) -> str:
        return self._team_id

    @property
    def dispatched_at(self) -> str:
        return self._dispatched_at

    @property
    def response_status(self) -> str:
        return self._response_status

    @response_status.setter
    def response_status(self, value: str) -> None:
        self._response_status = validate_response_status(value)

    @property
    def resolution_time(self) -> Optional[float]:
        return self._resolution_time

    @resolution_time.setter
    def resolution_time(self, value: Any) -> None:
        self._resolution_time = _optional_minutes(value)

    @property
    def resolved_at(self) -> Optional[str]:
        return self._resolved_at

    @resolved_at.setter
    def resolved_at(self, value: Optional[str]) -> None:
        self._resolved_at = value or None

    @property
    def notes(self) -> str:
        return self._notes

    @notes.setter
    def notes(self, value: str) -> None:
        self._notes = str(value or "").strip()[:300]

    @property
    def is_active(self) -> bool:
        return self._response_status != "Resolved"

    @property
    def step(self) -> int:
        """Progress index in :data:`RESPONSE_STATUSES` (0..3)."""
        return RESPONSE_STATUSES.index(self._response_status)

    def to_dict(self) -> dict[str, Any]:
        return {
            "assignment_id": self._id,
            "incident_id": self._incident_id,
            "team_id": self._team_id,
            "dispatched_at": self._dispatched_at,
            "response_status": self._response_status,
            "resolution_time": self._resolution_time,
            "resolved_at": self._resolved_at,
            "notes": self._notes,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Assignment":
        return cls(
            assignment_id=data["assignment_id"],
            incident_id=data["incident_id"],
            team_id=data["team_id"],
            dispatched_at=data.get("dispatched_at"),
            response_status=data.get("response_status") or "Dispatched",
            resolution_time=data.get("resolution_time"),
            resolved_at=data.get("resolved_at"),
            notes=data.get("notes") or "",
        )

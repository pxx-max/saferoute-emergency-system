"""Immutable domain constants for SafeRoute.

Every "enum" in the system is stored as a ``tuple`` on purpose: tuples are
immutable, hashable and ordered, so they can never be mutated at runtime and
their index doubles as a priority rank (e.g. ``SEVERITY_LEVELS.index("Critical") == 0``).
"""

from __future__ import annotations

#: Severity levels ordered from most to least urgent (index == priority rank).
SEVERITY_LEVELS: tuple[str, ...] = ("Critical", "High", "Medium", "Low")

#: Lifecycle states of an incident.
INCIDENT_STATUSES: tuple[str, ...] = ("Unresolved", "Dispatched", "In Progress", "Resolved")

#: Incident states that count as "open" / not yet resolved.
OPEN_STATUSES: tuple[str, ...] = ("Unresolved", "Dispatched", "In Progress")

#: Availability states of a response team.
TEAM_AVAILABILITY: tuple[str, ...] = ("Available", "Busy", "Offline")

#: Ordered response workflow for an assignment (index == progress step).
RESPONSE_STATUSES: tuple[str, ...] = ("Dispatched", "En Route", "On-Scene", "Resolved")

#: Common incident categories (free-text types are still accepted).
INCIDENT_TYPES: tuple[str, ...] = (
    "Fire",
    "Medical",
    "Traffic Accident",
    "Flood",
    "Gas Leak",
    "Power Outage",
    "Building Collapse",
    "Chemical Spill",
    "Public Disturbance",
    "Other",
)

#: Common team specializations.
SPECIALIZATIONS: tuple[str, ...] = (
    "Fire & Rescue",
    "Medical",
    "Traffic & Accident Response",
    "Hazardous Materials",
    "Flood & Water Rescue",
    "Power & Utilities",
    "General Response",
)

#: Known Bengaluru zones mapped to immutable (latitude, longitude) coordinate pairs.
AREA_COORDINATES: dict[str, tuple[float, float]] = {
    "Electronic City": (12.8452, 77.6602),
    "Koramangala": (12.9352, 77.6245),
    "Whitefield": (12.9698, 77.7500),
    "Indiranagar": (12.9784, 77.6408),
    "MG Road": (12.9756, 77.6050),
    "Hebbal": (13.0358, 77.5970),
    "Jayanagar": (12.9250, 77.5938),
    "Yelahanka": (13.1007, 77.5963),
}

#: Severity -> numeric rank used for sorting (dict comprehension over the tuple).
SEVERITY_RANK: dict[str, int] = {level: rank for rank, level in enumerate(SEVERITY_LEVELS)}

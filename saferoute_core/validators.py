"""Regex-based validation helpers for SafeRoute.

All format rules are expressed as pre-compiled regular expressions from the
standard :mod:`re` module. Each public validator returns the cleaned value or
raises :class:`ValueError` with a human-readable message.

Run the embedded examples with::

    python -m doctest saferoute_core/validators.py -v
"""

from __future__ import annotations

import re
from datetime import datetime

try:  # package import (normal case)
    from .constants import INCIDENT_STATUSES, RESPONSE_STATUSES, SEVERITY_LEVELS, TEAM_AVAILABILITY
except ImportError:  # pragma: no cover - allows `python -m doctest saferoute_core/validators.py`
    from constants import INCIDENT_STATUSES, RESPONSE_STATUSES, SEVERITY_LEVELS, TEAM_AVAILABILITY  # type: ignore

INCIDENT_ID_PATTERN = re.compile(r"^INC-\d{3,}$")
TEAM_ID_PATTERN = re.compile(r"^TEAM-\d{2,}$")
ASSIGNMENT_ID_PATTERN = re.compile(r"^ASN-\d{3,}$")
DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_PATTERN = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
#: Free-text fields: letters, digits, spaces and basic punctuation, 2-60 chars.
NAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 &/.,()'\-]{1,59}$")


def is_valid_incident_id(value: str) -> bool:
    """Return ``True`` if *value* matches ``INC-XXX`` (3+ digits).

    >>> is_valid_incident_id("INC-001")
    True
    >>> is_valid_incident_id("INC-1234")
    True
    >>> is_valid_incident_id("INC-12")
    False
    >>> is_valid_incident_id("inc-001")
    False
    """
    return bool(INCIDENT_ID_PATTERN.match(str(value)))


def is_valid_team_id(value: str) -> bool:
    """Return ``True`` if *value* matches ``TEAM-XX`` (2+ digits).

    >>> is_valid_team_id("TEAM-07")
    True
    >>> is_valid_team_id("TEAM-7")
    False
    >>> is_valid_team_id("SQUAD-07")
    False
    """
    return bool(TEAM_ID_PATTERN.match(str(value)))


def is_valid_date(value: str) -> bool:
    """Return ``True`` for a ``YYYY-MM-DD`` string that is also a real calendar date.

    >>> is_valid_date("2026-12-23")
    True
    >>> is_valid_date("2026-02-30")
    False
    >>> is_valid_date("23-12-2026")
    False
    """
    if not DATE_PATTERN.match(str(value)):
        return False
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        return False
    return True


def is_valid_time(value: str) -> bool:
    """Return ``True`` for a 24-hour ``HH:MM`` string.

    >>> is_valid_time("09:05")
    True
    >>> is_valid_time("23:59")
    True
    >>> is_valid_time("24:00")
    False
    >>> is_valid_time("9:05")
    False
    """
    return bool(TIME_PATTERN.match(str(value)))


def validate_incident_id(value: str) -> str:
    """Normalise and validate an incident ID, raising ``ValueError`` if malformed.

    >>> validate_incident_id(" inc-042 ")
    'INC-042'
    >>> validate_incident_id("INC-4")
    Traceback (most recent call last):
    ...
    ValueError: Invalid Incident ID 'INC-4': expected format INC-XXX (e.g. INC-001)
    """
    cleaned = str(value).strip().upper()
    if not is_valid_incident_id(cleaned):
        raise ValueError(f"Invalid Incident ID '{cleaned}': expected format INC-XXX (e.g. INC-001)")
    return cleaned


def validate_team_id(value: str) -> str:
    """Normalise and validate a team ID.

    >>> validate_team_id("team-03")
    'TEAM-03'
    >>> validate_team_id("TEAM-3")
    Traceback (most recent call last):
    ...
    ValueError: Invalid Team ID 'TEAM-3': expected format TEAM-XX (e.g. TEAM-01)
    """
    cleaned = str(value).strip().upper()
    if not is_valid_team_id(cleaned):
        raise ValueError(f"Invalid Team ID '{cleaned}': expected format TEAM-XX (e.g. TEAM-01)")
    return cleaned


def validate_date(value: str) -> str:
    """Validate a ``YYYY-MM-DD`` date string.

    >>> validate_date("2026-12-01")
    '2026-12-01'
    >>> validate_date("2026/12/01")
    Traceback (most recent call last):
    ...
    ValueError: Invalid date '2026/12/01': expected YYYY-MM-DD
    """
    cleaned = str(value).strip()
    if not is_valid_date(cleaned):
        raise ValueError(f"Invalid date '{cleaned}': expected YYYY-MM-DD")
    return cleaned


def validate_time(value: str) -> str:
    """Validate a 24-hour ``HH:MM`` time string.

    >>> validate_time("18:30")
    '18:30'
    >>> validate_time("18:60")
    Traceback (most recent call last):
    ...
    ValueError: Invalid time '18:60': expected 24-hour HH:MM
    """
    cleaned = str(value).strip()
    if not is_valid_time(cleaned):
        raise ValueError(f"Invalid time '{cleaned}': expected 24-hour HH:MM")
    return cleaned


def validate_choice(value: str, choices: tuple[str, ...], label: str) -> str:
    """Case-insensitively match *value* against an immutable tuple of *choices*.

    >>> validate_choice("critical", ("Critical", "High"), "severity")
    'Critical'
    >>> validate_choice("extreme", ("Critical", "High"), "severity")
    Traceback (most recent call last):
    ...
    ValueError: Invalid severity 'extreme': must be one of Critical, High
    """
    cleaned = str(value).strip()
    lookup = {choice.lower(): choice for choice in choices}
    if cleaned.lower() not in lookup:
        raise ValueError(f"Invalid {label} '{cleaned}': must be one of {', '.join(choices)}")
    return lookup[cleaned.lower()]


def validate_severity(value: str) -> str:
    """Validate a severity level.

    >>> validate_severity("HIGH")
    'High'
    """
    return validate_choice(value, SEVERITY_LEVELS, "severity")


def validate_status(value: str) -> str:
    """Validate an incident status.

    >>> validate_status("in progress")
    'In Progress'
    """
    return validate_choice(value, INCIDENT_STATUSES, "status")


def validate_availability(value: str) -> str:
    """Validate a team availability value.

    >>> validate_availability("busy")
    'Busy'
    """
    return validate_choice(value, TEAM_AVAILABILITY, "availability")


def validate_response_status(value: str) -> str:
    """Validate an assignment response status.

    >>> validate_response_status("on-scene")
    'On-Scene'
    """
    return validate_choice(value, RESPONSE_STATUSES, "response status")


def validate_name(value: str, label: str = "name") -> str:
    """Validate a short free-text label such as a location, type or team name.

    >>> validate_name("Electronic City", "location")
    'Electronic City'
    >>> validate_name("", "location")
    Traceback (most recent call last):
    ...
    ValueError: Invalid location '': use 2-60 letters, digits, spaces or basic punctuation
    """
    cleaned = re.sub(r"\s+", " ", str(value)).strip()
    if not NAME_PATTERN.match(cleaned):
        raise ValueError(f"Invalid {label} '{cleaned}': use 2-60 letters, digits, spaces or basic punctuation")
    return cleaned


def compile_search(query: str, use_regex: bool = True) -> re.Pattern[str]:
    """Compile a case-insensitive search pattern.

    When *use_regex* is ``True`` the query is treated as a regular expression;
    if it is not a valid regex it silently falls back to a literal match.

    >>> bool(compile_search("fire|flood").search("Flood"))
    True
    >>> bool(compile_search("INC-00[1-3]").search("inc-002"))
    True
    >>> compile_search("[unclosed").pattern
    '\\\\[unclosed'
    >>> bool(compile_search("a.c", use_regex=False).search("abc"))
    False
    """
    text = str(query).strip()
    if use_regex:
        try:
            return re.compile(text, re.IGNORECASE)
        except re.error:
            pass
    return re.compile(re.escape(text), re.IGNORECASE)


def regex_search(query: str, *values: str, use_regex: bool = True) -> bool:
    """Return ``True`` if *query* matches any of *values* (case-insensitive).

    >>> regex_search("^traffic", "Traffic Accident", "INC-003")
    True
    >>> regex_search("gas", "Fire", "INC-001")
    False
    """
    pattern = compile_search(query, use_regex)
    return any(pattern.search(str(v)) for v in values if v is not None)


if __name__ == "__main__":  # pragma: no cover
    import doctest

    doctest.testmod(verbose=True)

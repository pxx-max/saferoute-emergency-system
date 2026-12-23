"""Emergency analytics (Module C) built with functional programming + NumPy.

Techniques used on purpose:

* ``filter()`` + ``lambda``  - unresolved incidents, available teams, valid times.
* ``map()`` + ``lambda``     - summary views, resolution-time extraction.
* ``functools.reduce()``     - total resolution time and frequency counting.
* ``zip()``                  - pairing area names with counts and percentages.
* comprehensions             - area-wise grouping, severity categorisation.
* ``max()`` / ``min()`` with ``key=`` and ``default=`` - safe on empty data.
* ``numpy``                  - mean / min / max / std of response times.

Every function accepts model objects *or* plain dicts. Run the examples with::

    python -m doctest saferoute_core/analytics.py -v
"""

from __future__ import annotations

from functools import reduce
from typing import Any, Iterable, Optional

import numpy as np

try:  # package import (normal case)
    from .constants import OPEN_STATUSES, SEVERITY_LEVELS
except ImportError:  # pragma: no cover - allows `python -m doctest saferoute_core/analytics.py`
    from constants import OPEN_STATUSES, SEVERITY_LEVELS  # type: ignore


def _f(item: Any, name: str, default: Any = None) -> Any:
    """Read attribute *name* from a model object or key from a dict."""
    if isinstance(item, dict):
        return item.get(name, default)
    return getattr(item, name, default)


def _num(value: Any) -> Optional[float]:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


# --------------------------------------------------------------------- filters
def unresolved_incidents(incidents: Iterable[Any]) -> list[Any]:
    """Return incidents that are not ``Resolved`` using ``filter`` + ``lambda``.

    >>> data = [{"incident_id": "INC-001", "status": "Resolved"},
    ...         {"incident_id": "INC-002", "status": "Unresolved"},
    ...         {"incident_id": "INC-003", "status": "In Progress"}]
    >>> [i["incident_id"] for i in unresolved_incidents(data)]
    ['INC-002', 'INC-003']
    """
    return list(filter(lambda i: _f(i, "status") in OPEN_STATUSES, incidents))


def available_teams(teams: Iterable[Any]) -> list[Any]:
    """Return teams whose availability is ``Available`` (``filter`` + ``lambda``).

    >>> teams = [{"team_id": "TEAM-01", "availability": "Busy"},
    ...          {"team_id": "TEAM-02", "availability": "Available"}]
    >>> [t["team_id"] for t in available_teams(teams)]
    ['TEAM-02']
    """
    return list(filter(lambda t: _f(t, "availability") == "Available", teams))


# ------------------------------------------------------------------------- map
def summarize_incidents(incidents: Iterable[Any]) -> list[str]:
    """Map incidents to compact one-line summaries (``map`` + ``lambda``).

    >>> summarize_incidents([{"incident_id": "INC-001", "incident_type": "Fire",
    ...                       "location": "Hebbal", "severity": "High", "status": "Resolved"}])
    ['INC-001 | Fire @ Hebbal | High | Resolved']
    """
    return list(
        map(
            lambda i: f"{_f(i, 'incident_id')} | {_f(i, 'incident_type')} @ {_f(i, 'location')} | {_f(i, 'severity')} | {_f(i, 'status')}",
            incidents,
        )
    )


def extract_resolution_times(records: Iterable[Any]) -> list[float]:
    """Extract numeric ``resolution_time`` values, skipping blanks.

    Uses ``map`` to convert and ``filter`` to drop missing values.

    >>> extract_resolution_times([{"resolution_time": "30"}, {"resolution_time": None},
    ...                           {"resolution_time": 12.5}, {"resolution_time": ""}])
    [30.0, 12.5]
    """
    return list(filter(lambda t: t is not None, map(lambda r: _num(_f(r, "resolution_time")), records)))


# ---------------------------------------------------------------------- reduce
def total_resolution_time(times: Iterable[float]) -> float:
    """Aggregate total minutes with ``functools.reduce``.

    >>> total_resolution_time([30, 12.5, 7.5])
    50.0
    >>> total_resolution_time([])
    0.0
    """
    return float(reduce(lambda acc, t: acc + float(t), times, 0.0))


def frequency_count(values: Iterable[str]) -> dict[str, int]:
    """Count occurrences with ``functools.reduce`` (no ``Counter``).

    >>> frequency_count(["Fire", "Flood", "Fire"])
    {'Fire': 2, 'Flood': 1}
    """
    return reduce(lambda acc, v: {**acc, v: acc.get(v, 0) + 1}, values, {})


# ------------------------------------------------------------------ rankings
def top_incident_types(incidents: Iterable[Any], n: int = 3) -> list[tuple[str, int]]:
    """Top *n* most frequently reported incident types as ``(type, count)`` tuples.

    Ties are broken alphabetically for deterministic output.

    >>> data = [{"incident_type": t} for t in ["Fire", "Medical", "Fire", "Flood", "Medical", "Fire", "Gas Leak"]]
    >>> top_incident_types(data)
    [('Fire', 3), ('Medical', 2), ('Flood', 1)]
    """
    counts = frequency_count(map(lambda i: _f(i, "incident_type"), incidents))
    return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:n]


def area_frequency(incidents: Iterable[Any]) -> list[dict[str, Any]]:
    """Areas ranked by incident count, pairing names/counts/percentages with ``zip``.

    >>> area_frequency([{"location": "Hebbal"}, {"location": "Whitefield"}, {"location": "Hebbal"}])
    [{'area': 'Hebbal', 'count': 2, 'percentage': 66.67}, {'area': 'Whitefield', 'count': 1, 'percentage': 33.33}]
    """
    counts = frequency_count(map(lambda i: _f(i, "location"), incidents))
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    if not ranked:
        return []
    areas, totals = zip(*ranked)
    grand_total = sum(totals)
    percentages = [round(c / grand_total * 100, 2) for c in totals]
    return [{"area": a, "count": c, "percentage": p} for a, c, p in zip(areas, totals, percentages)]


def highest_frequency_area(incidents: Iterable[Any]) -> Optional[tuple[str, int]]:
    """``(area, count)`` with the most incidents, or ``None`` if empty (``max`` with ``default``).

    >>> highest_frequency_area([{"location": "Hebbal"}, {"location": "MG Road"}, {"location": "Hebbal"}])
    ('Hebbal', 2)
    >>> highest_frequency_area([]) is None
    True
    """
    counts = frequency_count(map(lambda i: _f(i, "location"), incidents))
    return max(sorted(counts.items()), key=lambda kv: kv[1], default=None)


def most_active_team(assignments: Iterable[Any], teams: Iterable[Any] = ()) -> Optional[dict[str, Any]]:
    """Team that handled the most assignments (``max`` with ``key`` + ``default``).

    >>> most_active_team([{"team_id": "TEAM-01"}, {"team_id": "TEAM-02"}, {"team_id": "TEAM-02"}],
    ...                  [{"team_id": "TEAM-02", "name": "Lifeline Medical"}])
    {'team_id': 'TEAM-02', 'name': 'Lifeline Medical', 'assignments': 2}
    >>> most_active_team([]) is None
    True
    """
    counts = frequency_count(map(lambda a: _f(a, "team_id"), assignments))
    best = max(sorted(counts.items()), key=lambda kv: kv[1], default=None)
    if best is None:
        return None
    names = {_f(t, "team_id"): _f(t, "name") for t in teams}
    return {"team_id": best[0], "name": names.get(best[0], best[0]), "assignments": best[1]}


def fastest_and_slowest(records: Iterable[Any], id_field: str = "incident_id") -> dict[str, Optional[dict[str, Any]]]:
    """Fastest / slowest resolved record using ``min`` / ``max`` with ``key`` and ``default``.

    >>> recs = [{"incident_id": "INC-001", "resolution_time": 40},
    ...         {"incident_id": "INC-002", "resolution_time": 15},
    ...         {"incident_id": "INC-003", "resolution_time": None}]
    >>> fastest_and_slowest(recs)
    {'fastest': {'id': 'INC-002', 'minutes': 15.0}, 'slowest': {'id': 'INC-001', 'minutes': 40.0}}
    >>> fastest_and_slowest([])
    {'fastest': None, 'slowest': None}
    """
    timed = [(_f(r, id_field), _num(_f(r, "resolution_time"))) for r in records]
    timed = [pair for pair in timed if pair[1] is not None]
    fastest = min(timed, key=lambda p: p[1], default=None)
    slowest = max(timed, key=lambda p: p[1], default=None)
    pack = lambda p: {"id": p[0], "minutes": p[1]} if p else None  # noqa: E731
    return {"fastest": pack(fastest), "slowest": pack(slowest)}


# ----------------------------------------------------------------------- numpy
def response_time_stats(times: Iterable[float]) -> dict[str, float]:
    """Mean / min / max / std-dev / median of response times with NumPy.

    Returns zeros for an empty dataset instead of raising.

    >>> response_time_stats([10, 20, 30, 40])
    {'count': 4, 'mean': 25.0, 'min': 10.0, 'max': 40.0, 'std': 11.18, 'median': 25.0, 'total': 100.0}
    >>> response_time_stats([])["mean"]
    0.0
    """
    values = list(times)
    if not values:
        return {"count": 0, "mean": 0.0, "min": 0.0, "max": 0.0, "std": 0.0, "median": 0.0, "total": 0.0}
    arr = np.array(values, dtype=float)
    return {
        "count": int(arr.size),
        "mean": round(float(np.mean(arr)), 2),
        "min": round(float(np.min(arr)), 2),
        "max": round(float(np.max(arr)), 2),
        "std": round(float(np.std(arr)), 2),
        "median": round(float(np.median(arr)), 2),
        "total": round(total_resolution_time(values), 2),
    }


def resolution_percentage(incidents: Iterable[Any]) -> float:
    """``(resolved / total) * 100`` rounded to 2 dp (0.0 when empty).

    >>> resolution_percentage([{"status": "Resolved"}, {"status": "Unresolved"}, {"status": "Resolved"}])
    66.67
    >>> resolution_percentage([])
    0.0
    """
    items = list(incidents)
    if not items:
        return 0.0
    resolved = len(list(filter(lambda i: _f(i, "status") == "Resolved", items)))
    return round(resolved / len(items) * 100, 2)


# ------------------------------------------------------------- comprehensions
def categorize_by_severity(incidents: Iterable[Any]) -> dict[str, list[Any]]:
    """Group incidents by severity for every level (dict + list comprehensions).

    >>> groups = categorize_by_severity([{"incident_id": "INC-001", "severity": "Low"},
    ...                                  {"incident_id": "INC-002", "severity": "Critical"}])
    >>> {k: [i["incident_id"] for i in v] for k, v in groups.items()}
    {'Critical': ['INC-002'], 'High': [], 'Medium': [], 'Low': ['INC-001']}
    """
    items = list(incidents)
    return {level: [i for i in items if _f(i, "severity") == level] for level in SEVERITY_LEVELS}


def severity_breakdown(incidents: Iterable[Any]) -> dict[str, int]:
    """Count of incidents per severity level.

    >>> severity_breakdown([{"severity": "High"}, {"severity": "High"}, {"severity": "Low"}])
    {'Critical': 0, 'High': 2, 'Medium': 0, 'Low': 1}
    """
    return {level: len(group) for level, group in categorize_by_severity(incidents).items()}


def area_wise_report(incidents: Iterable[Any]) -> list[dict[str, Any]]:
    """Area-wise incident report grouped by location (comprehension-based).

    >>> rows = area_wise_report([
    ...     {"location": "Hebbal", "severity": "High", "status": "Resolved", "incident_type": "Flood", "resolution_time": 30},
    ...     {"location": "Hebbal", "severity": "Low", "status": "Unresolved", "incident_type": "Fire", "resolution_time": None}])
    >>> rows[0]["area"], rows[0]["total"], rows[0]["unresolved"], rows[0]["severity"]["High"]
    ('Hebbal', 2, 1, 1)
    """
    items = list(incidents)
    areas = sorted({_f(i, "location") for i in items})
    grouped = {area: [i for i in items if _f(i, "location") == area] for area in areas}
    rows = []
    for area, group in grouped.items():
        times = extract_resolution_times(filter(lambda i: _f(i, "status") == "Resolved", group))
        types = top_incident_types(group, n=1)
        rows.append(
            {
                "area": area,
                "total": len(group),
                "resolved": sum(1 for i in group if _f(i, "status") == "Resolved"),
                "unresolved": sum(1 for i in group if _f(i, "status") in OPEN_STATUSES),
                "severity": severity_breakdown(group),
                "most_common_type": types[0][0] if types else None,
                "avg_resolution_time": response_time_stats(times)["mean"],
                "resolution_percentage": resolution_percentage(group),
                "incident_ids": sorted(_f(i, "incident_id") for i in group if _f(i, "incident_id")),
            }
        )
    return sorted(rows, key=lambda r: (-r["total"], r["area"]))


def team_performance(teams: Iterable[Any], assignments: Iterable[Any]) -> list[dict[str, Any]]:
    """Per-team dispatch counts, resolution % and NumPy response-time stats."""
    all_assignments = list(assignments)
    rows = []
    for team in teams:
        tid = _f(team, "team_id")
        mine = [a for a in all_assignments if _f(a, "team_id") == tid]
        resolved = [a for a in mine if _f(a, "response_status") == "Resolved"]
        stats = response_time_stats(extract_resolution_times(resolved))
        rows.append(
            {
                "team_id": tid,
                "name": _f(team, "name"),
                "specialization": _f(team, "specialization"),
                "availability": _f(team, "availability"),
                "dispatches": len(mine),
                "resolved": len(resolved),
                "active": len(mine) - len(resolved),
                "resolution_percentage": round(len(resolved) / len(mine) * 100, 2) if mine else 0.0,
                "avg_resolution_time": stats["mean"],
                "fastest_resolution": stats["min"],
                "slowest_resolution": stats["max"],
                "total_minutes": stats["total"],
            }
        )
    return sorted(rows, key=lambda r: (-r["dispatches"], r["team_id"]))


# ------------------------------------------------------------------ summaries
def full_summary(incidents: list[Any], teams: list[Any], assignments: list[Any]) -> dict[str, Any]:
    """Everything the dashboard's KPI cards and analytics tab need, in one dict."""
    resolved = list(filter(lambda i: _f(i, "status") == "Resolved", incidents))
    open_items = unresolved_incidents(incidents)
    times = extract_resolution_times(resolved)
    top_types = top_incident_types(incidents, 3)
    hotspot = highest_frequency_area(incidents)
    return {
        "total_incidents": len(incidents),
        "resolved_incidents": len(resolved),
        "unresolved_incidents": len(open_items),
        "resolution_percentage": resolution_percentage(incidents),
        "top_incident_types": [{"type": t, "count": c} for t, c in top_types],
        "incident_type_counts": frequency_count(map(lambda i: _f(i, "incident_type"), incidents)),
        "area_frequency": area_frequency(incidents),
        "hotspot_area": {"area": hotspot[0], "count": hotspot[1]} if hotspot else None,
        "response_time": response_time_stats(times),
        "fastest_slowest": fastest_and_slowest(resolved),
        "most_active_team": most_active_team(assignments, teams),
        "severity_breakdown": severity_breakdown(incidents),
        "open_severity_breakdown": severity_breakdown(open_items),
        "status_breakdown": frequency_count(map(lambda i: _f(i, "status"), incidents)),
        "teams_total": len(teams),
        "teams_available": len(available_teams(teams)),
        "active_assignments": sum(1 for a in assignments if _f(a, "response_status") != "Resolved"),
        "total_assignments": len(assignments),
    }


def performance_report(incidents: list[Any], teams: list[Any], assignments: list[Any]) -> dict[str, Any]:
    """Emergency response performance report (tables + overall KPIs)."""
    resolved = list(filter(lambda i: _f(i, "status") == "Resolved", incidents))
    return {
        "overall": {
            "total_incidents": len(incidents),
            "resolved_incidents": len(resolved),
            "resolution_percentage": resolution_percentage(incidents),
            "total_dispatches": len(assignments),
            "response_time": response_time_stats(extract_resolution_times(resolved)),
            "most_active_team": most_active_team(assignments, teams),
        },
        "teams": team_performance(teams, assignments),
        "severity_response": [
            {
                "severity": level,
                "count": len(group),
                "avg_resolution_time": response_time_stats(
                    extract_resolution_times(filter(lambda i: _f(i, "status") == "Resolved", group))
                )["mean"],
            }
            for level, group in categorize_by_severity(incidents).items()
        ],
    }


if __name__ == "__main__":  # pragma: no cover
    import doctest

    doctest.testmod(verbose=True)

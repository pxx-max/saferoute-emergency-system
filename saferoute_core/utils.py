"""Closures, decorators and generators used across SafeRoute.

* :func:`audit_log` - decorator recording every call, timestamp and duration.
* :func:`require_available_team` - decorator enforcing team availability before dispatch.
* :func:`make_id_generator` - closure (``nonlocal`` counter) producing sequential IDs.
* :func:`stream_unresolved_incidents` - generator lazily yielding open incidents by priority.
"""

from __future__ import annotations

import functools
import logging
import time
from collections import deque
from datetime import datetime
from typing import Any, Callable, Iterable, Iterator, TypeVar

from .constants import OPEN_STATUSES, SEVERITY_RANK

logger = logging.getLogger("saferoute.audit")
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("[%(asctime)s] %(name)s %(levelname)s: %(message)s"))
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False

#: Bounded in-memory audit trail (most recent 250 calls), exposed via ``/api/audit``.
AUDIT_TRAIL: deque[dict[str, Any]] = deque(maxlen=250)

F = TypeVar("F", bound=Callable[..., Any])


def audit_log(func: F) -> F:
    """Decorator: log the call, its wall-clock timestamp, duration and outcome.

    Each entry is appended to :data:`AUDIT_TRAIL` and emitted through the
    ``saferoute.audit`` logger. Exceptions are recorded and re-raised.
    """

    @functools.wraps(func)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        started = time.perf_counter()
        entry: dict[str, Any] = {
            "action": func.__name__,
            "timestamp": datetime.now().isoformat(timespec="seconds"),
            "args": [a for a in args[1:] if isinstance(a, (str, int, float))][:4],
        }
        try:
            result = func(*args, **kwargs)
            entry["outcome"] = "ok"
            return result
        except Exception as exc:
            entry["outcome"] = f"error: {exc}"
            raise
        finally:
            entry["duration_ms"] = round((time.perf_counter() - started) * 1000, 3)
            AUDIT_TRAIL.append(entry)
            logger.info("%s args=%s -> %s (%.3f ms)", entry["action"], entry["args"], entry["outcome"], entry["duration_ms"])

    return wrapper  # type: ignore[return-value]


def require_available_team(func: F) -> F:
    """Decorator for ``manager.assign_team(self, incident_id, team_id, ...)``.

    Looks the team up in ``self.teams`` *before* the wrapped function runs and
    raises :class:`ValueError` if it does not exist or is not ``Available``
    (``Busy`` / ``Offline``). This makes it impossible to dispatch an
    unavailable team, no matter which interface (API, CLI, tests) calls it.
    """

    @functools.wraps(func)
    def wrapper(self: Any, incident_id: str, team_id: str, *args: Any, **kwargs: Any) -> Any:
        key = str(team_id).strip().upper()
        team = self.teams.get(key)
        if team is None:
            raise ValueError(f"Team '{key}' does not exist")
        if team.availability != "Available":
            raise ValueError(
                f"Team {team.team_id} ({team.name}) is currently {team.availability} and cannot be assigned. "
                "Choose a team whose availability is 'Available'."
            )
        return func(self, incident_id, key, *args, **kwargs)

    return wrapper  # type: ignore[return-value]


def make_id_generator(prefix: str, start: int = 1, width: int = 3) -> Callable[[], str]:
    """Return a closure that produces sequential IDs such as ``INC-001``, ``INC-002``.

    The counter lives in the enclosing scope and is mutated with ``nonlocal``.
    The returned function also exposes ``.peek()`` (next ID without consuming)
    and ``.sync(existing_ids)`` (fast-forward past IDs that already exist).

    >>> next_team = make_id_generator("TEAM", start=7, width=2)
    >>> next_team(), next_team()
    ('TEAM-07', 'TEAM-08')
    """
    counter = start

    def generate() -> str:
        nonlocal counter
        new_id = f"{prefix}-{counter:0{width}d}"
        counter += 1
        return new_id

    def peek() -> str:
        return f"{prefix}-{counter:0{width}d}"

    def sync(existing_ids: Iterable[str]) -> None:
        nonlocal counter
        numbers = [int(i.split("-")[-1]) for i in existing_ids if str(i).startswith(f"{prefix}-") and i.split("-")[-1].isdigit()]
        counter = max(max(numbers, default=start - 1) + 1, start)

    generate.peek = peek  # type: ignore[attr-defined]
    generate.sync = sync  # type: ignore[attr-defined]
    return generate


def stream_unresolved_incidents(incidents: Iterable[Any]) -> Iterator[Any]:
    """Lazily ``yield`` open incidents, most severe (then oldest) first.

    Works with :class:`~saferoute_core.models.Incident` objects or plain dicts.
    Nothing is materialised beyond the sort key list, so callers can stop
    early (e.g. "next 3 emergencies to handle").
    """

    def _get(item: Any, field: str) -> Any:
        return item.get(field) if isinstance(item, dict) else getattr(item, field)

    open_items = (i for i in incidents if _get(i, "status") in OPEN_STATUSES)
    for incident in sorted(open_items, key=lambda i: (SEVERITY_RANK.get(_get(i, "severity"), 99), _get(i, "date"), _get(i, "time"))):
        yield incident

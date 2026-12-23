"""File-handling layer: CSV for incidents, JSON for teams and assignments.

* ``incidents.csv``    - read with :class:`csv.DictReader`, written with :class:`csv.DictWriter`.
* ``teams.json``       - read with :func:`json.load`, written with ``json.dump(..., indent=4)``.
* ``assignments.json`` - read with :func:`json.load`, written with ``json.dump(..., indent=4)``.

Storage location
----------------
* Locally the repository's ``./data/`` folder is used.
* On Vercel (``VERCEL`` env var set) the deployment filesystem is read-only
  outside ``/tmp``, so the seed files are copied once to ``/tmp/saferoute_data/``
  and all reads/writes go there.
* ``SAFEROUTE_DATA_DIR`` overrides both (used by the test-suite).
"""

from __future__ import annotations

import csv
import io
import json
import os
import shutil
from pathlib import Path
from typing import Any, Iterable

PROJECT_ROOT = Path(__file__).resolve().parent.parent
SEED_DIR = PROJECT_ROOT / "data"
VERCEL_DATA_DIR = Path("/tmp/saferoute_data")

INCIDENTS_FILE = "incidents.csv"
TEAMS_FILE = "teams.json"
ASSIGNMENTS_FILE = "assignments.json"
SEED_FILES: tuple[str, ...] = (INCIDENTS_FILE, TEAMS_FILE, ASSIGNMENTS_FILE)

#: Column order of incidents.csv.
INCIDENT_FIELDS: list[str] = [
    "incident_id",
    "incident_type",
    "location",
    "date",
    "time",
    "severity",
    "status",
    "description",
    "resolution_time",
    "assigned_team",
]


def resolve_data_dir() -> Path:
    """Pick the data directory for the current environment (see module docs)."""
    override = os.environ.get("SAFEROUTE_DATA_DIR")
    if override:
        return Path(override)
    if os.environ.get("VERCEL"):
        return VERCEL_DATA_DIR
    return SEED_DIR


class DataStore:
    """Reads and writes the three SafeRoute data files in :attr:`data_dir`."""

    def __init__(self, data_dir: str | Path | None = None, seed_dir: str | Path | None = None) -> None:
        self.data_dir = Path(data_dir) if data_dir else resolve_data_dir()
        self.seed_dir = Path(seed_dir) if seed_dir else SEED_DIR
        self.ensure_seeded()

    # ------------------------------------------------------------------ setup
    def path(self, filename: str) -> Path:
        return self.data_dir / filename

    def ensure_seeded(self, force: bool = False) -> None:
        """Create :attr:`data_dir` and copy any missing seed files into it."""
        self.data_dir.mkdir(parents=True, exist_ok=True)
        if self.data_dir.resolve() == self.seed_dir.resolve():
            return
        for name in SEED_FILES:
            src, dst = self.seed_dir / name, self.data_dir / name
            if src.exists() and (force or not dst.exists()):
                shutil.copyfile(src, dst)

    def reset_to_seed(self) -> None:
        """Overwrite working files with the pristine seed data."""
        self.ensure_seeded(force=True)

    # -------------------------------------------------------------- incidents
    @staticmethod
    def parse_incidents_csv(text: str) -> list[dict[str, Any]]:
        """Parse CSV text (e.g. an uploaded file) into a list of row dicts."""
        reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
        missing = {"incident_id", "incident_type", "location", "date", "time", "severity"} - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"incidents CSV is missing required column(s): {', '.join(sorted(missing))}")
        return [{k: (v.strip() if isinstance(v, str) else v) for k, v in row.items() if k} for row in reader]

    @staticmethod
    def incidents_to_csv(rows: Iterable[dict[str, Any]]) -> str:
        """Serialise incident dicts to CSV text using :class:`csv.DictWriter`."""
        buffer = io.StringIO()
        writer = csv.DictWriter(buffer, fieldnames=INCIDENT_FIELDS, extrasaction="ignore", lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow({k: ("" if row.get(k) is None else row.get(k)) for k in INCIDENT_FIELDS})
        return buffer.getvalue()

    def load_incidents(self) -> list[dict[str, Any]]:
        path = self.path(INCIDENTS_FILE)
        if not path.exists():
            return []
        with path.open("r", newline="", encoding="utf-8") as handle:
            reader = csv.DictReader(handle)
            return [dict(row) for row in reader]

    def save_incidents(self, rows: Iterable[dict[str, Any]]) -> Path:
        path = self.path(INCIDENTS_FILE)
        with path.open("w", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=INCIDENT_FIELDS, extrasaction="ignore")
            writer.writeheader()
            for row in rows:
                writer.writerow({k: ("" if row.get(k) is None else row.get(k)) for k in INCIDENT_FIELDS})
        return path

    # ------------------------------------------------------------- JSON files
    @staticmethod
    def parse_json_list(text: str, label: str) -> list[dict[str, Any]]:
        """Parse uploaded JSON text; accepts a list or ``{"<label>": [...]}``."""
        try:
            data = json.loads(text)
        except json.JSONDecodeError as exc:
            raise ValueError(f"{label} file is not valid JSON: {exc.msg} (line {exc.lineno})") from exc
        if isinstance(data, dict) and isinstance(data.get(label), list):
            data = data[label]
        if not isinstance(data, list) or not all(isinstance(item, dict) for item in data):
            raise ValueError(f"{label} JSON must be a list of objects")
        return data

    def _load_json(self, filename: str) -> list[dict[str, Any]]:
        path = self.path(filename)
        if not path.exists():
            return []
        with path.open("r", encoding="utf-8") as handle:
            data = json.load(handle)
        return data if isinstance(data, list) else []

    def _save_json(self, filename: str, rows: Iterable[dict[str, Any]]) -> Path:
        path = self.path(filename)
        with path.open("w", encoding="utf-8") as handle:
            json.dump(list(rows), handle, indent=4)
            handle.write("\n")
        return path

    def load_teams(self) -> list[dict[str, Any]]:
        return self._load_json(TEAMS_FILE)

    def save_teams(self, rows: Iterable[dict[str, Any]]) -> Path:
        return self._save_json(TEAMS_FILE, rows)

    def load_assignments(self) -> list[dict[str, Any]]:
        return self._load_json(ASSIGNMENTS_FILE)

    def save_assignments(self, rows: Iterable[dict[str, Any]]) -> Path:
        return self._save_json(ASSIGNMENTS_FILE, rows)

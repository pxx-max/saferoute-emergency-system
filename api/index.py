"""SafeRoute FastAPI application (Vercel Python serverless entry point).

Vercel routes every ``/api/*`` request here (see ``vercel.json``). Locally run::

    uvicorn api.index:app --reload --port 8000
"""

from __future__ import annotations

import itertools
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Literal, Optional

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi import APIRouter, FastAPI, Query, Request  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import HTMLResponse, JSONResponse, PlainTextResponse, Response  # noqa: E402
from pydantic import BaseModel, Field  # noqa: E402

from saferoute_core import reports  # noqa: E402
from saferoute_core.manager import EmergencyManager, NotFoundError  # noqa: E402
from saferoute_core.utils import AUDIT_TRAIL, stream_unresolved_incidents  # noqa: E402

app = FastAPI(
    title="SafeRoute API",
    description="Emergency Response & Incident Management System",
    version="1.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class EnsureApiPrefix:
    """ASGI middleware: accept both ``/api/x`` and ``/x`` (in case a proxy strips the prefix)."""

    def __init__(self, asgi_app: Any) -> None:
        self.app = asgi_app

    async def __call__(self, scope: dict, receive: Any, send: Any) -> None:
        if scope.get("type") == "http":
            path = scope.get("path", "")
            if not path.startswith("/api"):
                scope = dict(scope)
                scope["path"] = "/api" + (path if path.startswith("/") else "/" + path)
        await self.app(scope, receive, send)


app.add_middleware(EnsureApiPrefix)

_manager: Optional[EmergencyManager] = None


def get_manager() -> EmergencyManager:
    """Lazily create the process-wide manager (one per serverless instance)."""
    global _manager
    if _manager is None:
        _manager = EmergencyManager()
    return _manager


@app.exception_handler(ValueError)
async def value_error_handler(_: Request, exc: ValueError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(NotFoundError)
async def not_found_handler(_: Request, exc: NotFoundError) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})


# ------------------------------------------------------------------ schemas
class IncidentIn(BaseModel):
    incident_id: Optional[str] = Field(None, description="Optional; auto-generated as INC-XXX when blank")
    incident_type: str
    location: str
    date: Optional[str] = None
    time: Optional[str] = None
    severity: str
    status: Optional[str] = "Unresolved"
    description: str = ""


class IncidentUpdate(BaseModel):
    incident_type: Optional[str] = None
    location: Optional[str] = None
    date: Optional[str] = None
    time: Optional[str] = None
    severity: Optional[str] = None
    status: Optional[str] = None
    description: Optional[str] = None
    resolution_time: Optional[float] = None


class TeamIn(BaseModel):
    team_id: Optional[str] = None
    name: str
    specialization: str
    availability: str = "Available"
    base_location: Optional[str] = None


class TeamUpdate(BaseModel):
    name: Optional[str] = None
    specialization: Optional[str] = None
    availability: Optional[str] = None
    base_location: Optional[str] = None


class AssignIn(BaseModel):
    incident_id: str
    team_id: str
    notes: str = ""


class StatusIn(BaseModel):
    response_status: str
    resolution_time: Optional[float] = None


class ImportIn(BaseModel):
    incidents_csv: Optional[str] = None
    teams_json: Optional[str] = None
    assignments_json: Optional[str] = None


def _download(content: str | bytes, filename: str, media_type: str) -> Response:
    return Response(content=content, media_type=media_type, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


def _stamp() -> str:
    return datetime.now().strftime("%Y%m%d_%H%M")


router = APIRouter(prefix="/api")


# ------------------------------------------------------------------ system
@router.get("/health")
def health() -> dict[str, Any]:
    m = get_manager()
    return {
        "status": "ok",
        "service": "SafeRoute Emergency Response API",
        "version": "1.0.0",
        "python": sys.version.split()[0],
        "data_dir": str(m.store.data_dir),
        "counts": m.counts(),
        "time": datetime.now().isoformat(timespec="seconds"),
    }


@router.get("/meta")
def meta() -> dict[str, Any]:
    return get_manager().metadata()


@router.get("/audit")
def audit(limit: int = Query(50, ge=1, le=250)) -> list[dict[str, Any]]:
    return list(reversed(AUDIT_TRAIL))[:limit]


# ---------------------------------------------------------- Module A: incidents
@router.get("/incidents")
def list_incidents(
    severity: Optional[str] = None,
    status: Optional[str] = None,
    location: Optional[str] = None,
    unresolved_only: bool = False,
    q: Optional[str] = None,
    field: Literal["all", "id", "type"] = "all",
    regex: bool = True,
    sort_by: str = "date",
    order: Literal["asc", "desc"] = "desc",
) -> list[dict[str, Any]]:
    items = get_manager().list_incidents(
        severity=severity, status=status, location=location, unresolved_only=unresolved_only,
        query=q, field=field, use_regex=regex, sort_by=sort_by, descending=order == "desc",
    )
    return [i.to_dict() for i in items]


@router.get("/incidents/search")
def search_incidents(q: str = Query(..., min_length=1), field: Literal["all", "id", "type"] = "all", regex: bool = True) -> dict[str, Any]:
    results = get_manager().search_incidents(q, field=field, use_regex=regex)
    return {"query": q, "field": field, "regex": regex, "count": len(results), "results": [i.to_dict() for i in results]}


@router.get("/incidents/unresolved")
def unresolved(limit: Optional[int] = Query(None, ge=1)) -> list[dict[str, Any]]:
    """Open incidents by priority, pulled lazily from the generator."""
    stream = stream_unresolved_incidents(get_manager().incidents.values())
    return [i.to_dict() for i in itertools.islice(stream, limit)]


@router.get("/incidents/by-severity")
def by_severity() -> dict[str, list[dict[str, Any]]]:
    return {level: [i.to_dict() for i in group] for level, group in get_manager().categorize_by_severity().items()}


@router.get("/incidents/{incident_id}")
def get_incident(incident_id: str) -> dict[str, Any]:
    m = get_manager()
    incident = m.get_incident(incident_id)
    data = incident.to_dict()
    data["assignments"] = [a.to_dict() for a in m.assignments if a.incident_id == incident.incident_id]
    return data


@router.post("/incidents", status_code=201)
def create_incident(body: IncidentIn) -> dict[str, Any]:
    return get_manager().register_incident(body.model_dump()).to_dict()


@router.put("/incidents/{incident_id}")
def update_incident(incident_id: str, body: IncidentUpdate) -> dict[str, Any]:
    return get_manager().update_incident(incident_id, body.model_dump(exclude_none=True)).to_dict()


# --------------------------------------------------------------- Module B: teams
@router.get("/teams")
def list_teams(availability: Optional[str] = None) -> list[dict[str, Any]]:
    rows = get_manager().team_dicts()
    if availability:
        rows = [r for r in rows if r["availability"].lower() == availability.lower()]
    return rows


@router.post("/teams", status_code=201)
def create_team(body: TeamIn) -> dict[str, Any]:
    return get_manager().register_team(body.model_dump()).to_dict()


@router.put("/teams/{team_id}")
def update_team(team_id: str, body: TeamUpdate) -> dict[str, Any]:
    return get_manager().update_team(team_id, body.model_dump(exclude_none=True)).to_dict()


@router.get("/teams/{team_id}/availability")
def team_availability(team_id: str) -> dict[str, Any]:
    return get_manager().check_availability(team_id)


@router.get("/assignments")
def list_assignments(active_only: bool = False) -> list[dict[str, Any]]:
    rows = get_manager().assignment_dicts()
    return [r for r in rows if r["response_status"] != "Resolved"] if active_only else rows


@router.post("/assignments", status_code=201)
def assign_team(body: AssignIn) -> dict[str, Any]:
    """Dispatch a team. Returns HTTP 400 if the team is Busy/Offline."""
    m = get_manager()
    assignment = m.assign_team(body.incident_id.strip().upper(), body.team_id, notes=body.notes)
    return {
        "assignment": assignment.to_dict(),
        "incident": m.get_incident(assignment.incident_id).to_dict(),
        "team": m.get_team(assignment.team_id).to_dict(),
    }


@router.put("/assignments/{assignment_id}/status")
def update_response_status(assignment_id: str, body: StatusIn) -> dict[str, Any]:
    m = get_manager()
    assignment = m.update_response_status(assignment_id, body.response_status, body.resolution_time)
    return {
        "assignment": assignment.to_dict(),
        "incident": m.get_incident(assignment.incident_id).to_dict(),
        "team": m.get_team(assignment.team_id).to_dict(),
    }


# ------------------------------------------------------------ Module C: analytics
@router.get("/analytics")
def analytics_summary() -> dict[str, Any]:
    return get_manager().analytics_summary()


@router.get("/analytics/charts")
def analytics_charts() -> dict[str, Any]:
    from saferoute_core import charts

    m = get_manager()
    rendered = charts.render_all_charts(list(m.incidents.values()), list(m.teams.values()), m.assignments)
    return {
        "format": "svg/base64",
        "mime_type": "image/svg+xml",
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "charts": rendered,
    }


@router.get("/analytics/charts/{name}.svg")
@router.get("/analytics/charts/{name}")
def analytics_chart_svg(name: str) -> Response:
    from saferoute_core import charts

    clean = name.removesuffix(".svg").removesuffix(".png")
    m = get_manager()
    svg = charts.render_chart(clean, list(m.incidents.values()), list(m.teams.values()), m.assignments)
    return Response(content=svg, media_type="image/svg+xml")


# ----------------------------------------------------------- Module D: reports
@router.get("/reports/area")
def area_report(format: Literal["json", "csv", "html"] = "json", download: bool = False) -> Any:
    m = get_manager()
    rows = m.area_report()
    if format == "csv":
        return _download(reports.area_report_csv(rows), f"area_report_{_stamp()}.csv", "text/csv")
    if format == "html":
        from saferoute_core import charts

        page = reports.area_report_html(rows, charts.to_base64(charts.area_frequency_chart(list(m.incidents.values()))))
        return _download(page, f"area_report_{_stamp()}.html", "text/html") if download else HTMLResponse(page)
    payload = {"generated_at": datetime.now().isoformat(timespec="seconds"), "areas": rows}
    if download:
        import json

        return _download(json.dumps(payload, indent=4), f"area_report_{_stamp()}.json", "application/json")
    return payload


@router.get("/reports/performance")
def performance_report(format: Literal["json", "csv", "html"] = "json", download: bool = False, include_chart: bool = True) -> Any:
    from saferoute_core import charts

    m = get_manager()
    report = m.performance_report()
    if format == "csv":
        return _download(reports.performance_report_csv(report), f"performance_report_{_stamp()}.csv", "text/csv")
    teams, incidents = list(m.teams.values()), list(m.incidents.values())
    if format == "html":
        page = reports.performance_report_html(
            report,
            {
                "team_performance": charts.to_base64(charts.team_performance_chart(teams, m.assignments)),
                "response_time": charts.to_base64(charts.response_time_chart(incidents)),
            },
        )
        return _download(page, f"performance_report_{_stamp()}.html", "text/html") if download else HTMLResponse(page)
    payload: dict[str, Any] = {"generated_at": datetime.now().isoformat(timespec="seconds"), **report}
    if include_chart:
        payload["chart"] = charts.to_base64(charts.team_performance_chart(teams, m.assignments))
    if download:
        import json

        return _download(json.dumps(payload, indent=4), f"performance_report_{_stamp()}.json", "application/json")
    return payload


@router.get("/export/incidents.csv")
def export_incidents() -> Response:
    m = get_manager()
    return _download(m.store.incidents_to_csv(m.incident_dicts()), "incidents.csv", "text/csv")


@router.get("/export/assignments.json")
def export_assignments() -> Response:
    import json

    return _download(json.dumps([a.to_dict() for a in get_manager().assignments], indent=4), "assignments.json", "application/json")


@router.get("/export/teams.json")
def export_teams() -> Response:
    import json

    return _download(json.dumps([t.to_dict() for t in get_manager().teams.values()], indent=4), "teams.json", "application/json")


@router.get("/data/status")
def data_status() -> dict[str, Any]:
    m = get_manager()
    files = {}
    for name in ("incidents.csv", "teams.json", "assignments.json"):
        p = m.store.path(name)
        files[name] = {"exists": p.exists(), "bytes": p.stat().st_size if p.exists() else 0,
                       "modified": datetime.fromtimestamp(p.stat().st_mtime).isoformat(timespec="seconds") if p.exists() else None}
    return {"data_dir": str(m.store.data_dir), "counts": m.counts(), "files": files}


@router.post("/data/save")
def data_save() -> dict[str, Any]:
    m = get_manager()
    return {"saved": m.save(), "counts": m.counts()}


@router.post("/data/reload")
def data_reload() -> dict[str, Any]:
    return {"reloaded": get_manager().load()}


@router.post("/data/reset")
def data_reset() -> dict[str, Any]:
    return {"reset": get_manager().reset()}


@router.post("/data/import")
def data_import(body: ImportIn) -> dict[str, Any]:
    return {"imported": get_manager().import_records(body.incidents_csv, body.teams_json, body.assignments_json)}


@router.get("/", response_class=PlainTextResponse)
def root() -> str:
    return "SafeRoute API - see /api/docs"


app.include_router(router)

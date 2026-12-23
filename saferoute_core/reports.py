"""Report generators (Module D): area-wise and response-performance reports.

Each report can be produced as JSON-ready dicts, CSV text (``csv.DictWriter``)
or a self-contained printable HTML page (charts embedded as base64 PNGs).
"""

from __future__ import annotations

import csv
import html
import io
import json
from datetime import datetime
from pathlib import Path
from typing import Any

from .constants import SEVERITY_LEVELS

AREA_CSV_FIELDS = ["area", "total", "resolved", "unresolved", *[f"severity_{s.lower()}" for s in SEVERITY_LEVELS],
                   "most_common_type", "avg_resolution_time", "resolution_percentage", "incident_ids"]
TEAM_CSV_FIELDS = ["team_id", "name", "specialization", "availability", "dispatches", "resolved", "active",
                   "resolution_percentage", "avg_resolution_time", "fastest_resolution", "slowest_resolution", "total_minutes"]


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def area_report_csv(rows: list[dict[str, Any]]) -> str:
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=AREA_CSV_FIELDS, lineterminator="\n")
    writer.writeheader()
    for row in rows:
        flat = {k: row.get(k) for k in AREA_CSV_FIELDS if not k.startswith("severity_")}
        flat.update({f"severity_{s.lower()}": row["severity"].get(s, 0) for s in SEVERITY_LEVELS})
        flat["incident_ids"] = " ".join(row.get("incident_ids", []))
        writer.writerow(flat)
    return buffer.getvalue()


def performance_report_csv(report: dict[str, Any]) -> str:
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=TEAM_CSV_FIELDS, extrasaction="ignore", lineterminator="\n")
    writer.writeheader()
    writer.writerows(report["teams"])
    overall = report["overall"]
    rt = overall["response_time"]
    buffer.write("\n# Overall\n")
    buffer.write(f"total_incidents,{overall['total_incidents']}\nresolved_incidents,{overall['resolved_incidents']}\n")
    buffer.write(f"resolution_percentage,{overall['resolution_percentage']}\ntotal_dispatches,{overall['total_dispatches']}\n")
    buffer.write(f"avg_resolution_time,{rt['mean']}\nmin_resolution_time,{rt['min']}\nmax_resolution_time,{rt['max']}\nstd_resolution_time,{rt['std']}\n")
    return buffer.getvalue()


_STYLE = """
body{font-family:system-ui,Segoe UI,Arial,sans-serif;background:#fff;color:#0f172a;margin:32px;}
h1{margin:0 0 4px;font-size:22px}h2{margin-top:28px;font-size:16px;border-bottom:2px solid #0f172a;padding-bottom:4px}
.meta{color:#475569;font-size:12px;margin-bottom:16px}
table{border-collapse:collapse;width:100%;font-size:12px;margin-top:8px}
th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#0f172a;color:#fff}
tr:nth-child(even) td{background:#f1f5f9}.kpis{display:flex;gap:12px;flex-wrap:wrap}
.kpi{border:1px solid #cbd5e1;border-radius:8px;padding:10px 14px;min-width:140px}
.kpi b{display:block;font-size:20px}.kpi span{font-size:11px;color:#475569;text-transform:uppercase}
img{max-width:100%;border-radius:8px;margin-top:10px}
.c{color:#dc2626;font-weight:600}.h{color:#ea580c;font-weight:600}.m{color:#d97706;font-weight:600}.l{color:#059669;font-weight:600}
@media print{body{margin:12mm}button{display:none}}
"""


def _table(headers: list[str], rows: list[list[Any]]) -> str:
    head = "".join(f"<th>{html.escape(str(h))}</th>" for h in headers)
    body = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in row) + "</tr>" for row in rows)
    return f"<table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>"


def _page(title: str, content: str) -> str:
    return (
        f"<!doctype html><html><head><meta charset='utf-8'><title>{html.escape(title)}</title><style>{_STYLE}</style></head>"
        f"<body><button onclick='window.print()' style='float:right;padding:8px 14px'>Print / Save PDF</button>"
        f"<h1>SafeRoute — {html.escape(title)}</h1><div class='meta'>Generated {_now()} · Emergency Response &amp; Incident Management System</div>"
        f"{content}</body></html>"
    )


def area_report_html(rows: list[dict[str, Any]], chart_b64: str | None = None) -> str:
    table = _table(
        ["Area", "Total", "Resolved", "Unresolved", "Critical", "High", "Medium", "Low", "Most common", "Avg res. (min)", "Resolution %"],
        [
            [
                f"<b>{html.escape(r['area'])}</b>", r["total"], r["resolved"], r["unresolved"],
                f"<span class='c'>{r['severity']['Critical']}</span>", f"<span class='h'>{r['severity']['High']}</span>",
                f"<span class='m'>{r['severity']['Medium']}</span>", f"<span class='l'>{r['severity']['Low']}</span>",
                html.escape(str(r["most_common_type"] or "-")), r["avg_resolution_time"], f"{r['resolution_percentage']}%",
            ]
            for r in rows
        ],
    )
    chart = f"<h2>Hotspot chart</h2><img alt='Area frequency chart' src='data:image/svg+xml;base64,{chart_b64}'/>" if chart_b64 else ""
    return _page("Area-wise Incident Report", f"<h2>Incidents grouped by location</h2>{table}{chart}")


def performance_report_html(report: dict[str, Any], charts_b64: dict[str, str] | None = None) -> str:
    o = report["overall"]
    rt = o["response_time"]
    top = o["most_active_team"]
    kpis = "".join(
        f"<div class='kpi'><span>{label}</span><b>{value}</b></div>"
        for label, value in [
            ("Total incidents", o["total_incidents"]),
            ("Resolved", o["resolved_incidents"]),
            ("Resolution %", f"{o['resolution_percentage']}%"),
            ("Dispatches", o["total_dispatches"]),
            ("Avg resolution", f"{rt['mean']} min"),
            ("Min / Max", f"{rt['min']} / {rt['max']} min"),
            ("Std deviation", f"{rt['std']} min"),
            ("Most active team", html.escape(f"{top['team_id']} ({top['assignments']})") if top else "-"),
        ]
    )
    teams = _table(
        ["Team", "Name", "Specialization", "Availability", "Dispatches", "Resolved", "Active", "Resolution %", "Avg (min)", "Fastest", "Slowest"],
        [
            [t["team_id"], html.escape(t["name"]), html.escape(t["specialization"]), t["availability"], t["dispatches"], t["resolved"],
             t["active"], f"{t['resolution_percentage']}%", t["avg_resolution_time"], t["fastest_resolution"], t["slowest_resolution"]]
            for t in report["teams"]
        ],
    )
    sev = _table(["Severity", "Incidents", "Avg resolution (min)"],
                 [[s["severity"], s["count"], s["avg_resolution_time"]] for s in report["severity_response"]])
    charts = "".join(
        f"<img alt='{name}' src='data:image/svg+xml;base64,{b64}'/>" for name, b64 in (charts_b64 or {}).items()
    )
    content = f"<h2>Overall KPIs</h2><div class='kpis'>{kpis}</div><h2>Team performance</h2>{teams}<h2>Response by severity</h2>{sev}"
    if charts:
        content += f"<h2>Analytics charts (NumPy SVG)</h2>{charts}"
    return _page("Emergency Response Performance Report", content)


def export_all(manager: Any, out_dir: str | Path) -> dict[str, str]:
    """Write every report/export file into *out_dir* (used by the CLI)."""
    from . import charts  # local import keeps matplotlib off the hot path

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    incidents, teams, assignments = list(manager.incidents.values()), list(manager.teams.values()), manager.assignments
    area_rows = manager.area_report()
    perf = manager.performance_report()
    files = {
        "incidents.csv": manager.store.incidents_to_csv(manager.incident_dicts()),
        "assignments.json": json.dumps([a.to_dict() for a in assignments], indent=4),
        "teams.json": json.dumps([t.to_dict() for t in teams], indent=4),
        "area_report.csv": area_report_csv(area_rows),
        "area_report.json": json.dumps(area_rows, indent=4),
        "performance_report.csv": performance_report_csv(perf),
        "performance_report.json": json.dumps(perf, indent=4),
    }
    written = {}
    for name, text in files.items():
        (out / name).write_text(text, encoding="utf-8")
        written[name] = str(out / name)
    area_svg = charts.area_frequency_chart(incidents)
    perf_svg = charts.team_performance_chart(teams, assignments)
    (out / "area_frequency.svg").write_bytes(area_svg)
    (out / "team_performance.svg").write_bytes(perf_svg)
    (out / "area_report.html").write_text(area_report_html(area_rows, charts.to_base64(area_svg)), encoding="utf-8")
    (out / "performance_report.html").write_text(
        performance_report_html(perf, {"team_performance": charts.to_base64(perf_svg)}), encoding="utf-8"
    )
    for name in ("area_frequency.svg", "team_performance.svg", "area_report.html", "performance_report.html"):
        written[name] = str(out / name)
    return written

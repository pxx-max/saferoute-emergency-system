#!/usr/bin/env python3
"""SafeRoute command-line interface (``argparse``).

Examples
--------
    python cli.py --help
    python cli.py --list-incidents
    python cli.py --list-incidents --unresolved-only --severity Critical
    python cli.py --analytics
    python cli.py --register-incident "Fire,Hebbal,High,Transformer fire near flyover"
    python cli.py --export-reports exports
"""

from __future__ import annotations

import argparse
from datetime import datetime
from pathlib import Path
from typing import Optional, Sequence

from saferoute_core.constants import INCIDENT_TYPES, SEVERITY_LEVELS
from saferoute_core.manager import EmergencyManager
from saferoute_core.reports import export_all
from saferoute_core.storage import DataStore


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="saferoute",
        description="SafeRoute — Emergency Response & Incident Management System CLI",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Examples:\n"
            "  python cli.py --list-incidents\n"
            "  python cli.py --list-incidents --unresolved-only\n"
            "  python cli.py --register-incident 'Gas Leak,Whitefield,Critical,Pipeline leak at Gate 2'\n"
            "  python cli.py --analytics\n"
            "  python cli.py --export-reports ./exports\n"
        ),
    )
    parser.add_argument(
        "--data-dir",
        default=None,
        help="Optional directory for CSV/JSON persistence (defaults to ./data or /tmp/saferoute_data on Vercel).",
    )
    parser.add_argument(
        "--register-incident",
        metavar="SPEC",
        help=(
            "Register an incident as 'Type,Location,Severity,Description' "
            f"(Severity: {', '.join(SEVERITY_LEVELS)}; common types: {', '.join(INCIDENT_TYPES[:6])})."
        ),
    )
    parser.add_argument(
        "--list-incidents",
        action="store_true",
        help="Display incidents in a formatted tactical table.",
    )
    parser.add_argument(
        "--unresolved-only",
        action="store_true",
        help="Filter --list-incidents to open/unresolved incidents only.",
    )
    parser.add_argument(
        "--severity",
        choices=SEVERITY_LEVELS,
        default=None,
        help="Filter --list-incidents by severity level.",
    )
    parser.add_argument(
        "--search",
        default=None,
        help="Case-insensitive regex search query by Incident ID or Type.",
    )
    parser.add_argument(
        "--list-teams",
        action="store_true",
        help="Display all registered emergency response teams and availability.",
    )
    parser.add_argument(
        "--assign",
        nargs=2,
        metavar=("INCIDENT_ID", "TEAM_ID"),
        help="Dispatch an Available team to an incident (e.g. --assign INC-012 TEAM-02).",
    )
    parser.add_argument(
        "--analytics",
        action="store_true",
        help="Compute and print full emergency analytics (Top 3 types, hotspots, NumPy stats, active team).",
    )
    parser.add_argument(
        "--export-reports",
        nargs="?",
        const="exports",
        default=None,
        metavar="OUT_DIR",
        help="Export CSV/JSON/HTML reports and Matplotlib PNG charts into OUT_DIR (default: ./exports).",
    )
    return parser


def _parse_incident_spec(spec: str) -> dict[str, str]:
    parts = [p.strip() for p in spec.split(",", 3)]
    if len(parts) < 3:
        raise ValueError(
            "Expected '--register-incident \"Type,Location,Severity[,Description]\"' "
            "(e.g. 'Fire,Koramangala,High,Kitchen fire in 5th Block')"
        )
    now = datetime.now()
    return {
        "incident_type": parts[0],
        "location": parts[1],
        "severity": parts[2],
        "description": parts[3] if len(parts) > 3 else "",
        "date": now.strftime("%Y-%m-%d"),
        "time": now.strftime("%H:%M"),
    }


def _print_incidents(manager: EmergencyManager, severity: Optional[str], unresolved_only: bool, query: Optional[str]) -> None:
    items = manager.list_incidents(severity=severity, unresolved_only=unresolved_only, query=query)
    print(f"\n=== SAFEROUTE INCIDENTS ({len(items)} record(s)) ===")
    header = f"{'ID':<9} {'TYPE':<18} {'LOCATION':<17} {'DATE & TIME':<17} {'SEVERITY':<10} {'STATUS':<13} {'TEAM':<8} {'MIN':>5}"
    print(header)
    print("-" * len(header))
    for inc in items:
        mins = f"{inc.resolution_time:.0f}" if inc.resolution_time is not None else "-"
        team = inc.assigned_team or "-"
        print(
            f"{inc.incident_id:<9} {inc.incident_type[:17]:<18} {inc.location[:16]:<17} "
            f"{inc.timestamp:<17} {inc.severity:<10} {inc.status:<13} {team:<8} {mins:>5}"
        )


def _print_teams(manager: EmergencyManager) -> None:
    rows = manager.team_dicts()
    print(f"\n=== EMERGENCY RESPONSE TEAMS ({len(rows)}) ===")
    header = f"{'TEAM ID':<9} {'NAME':<30} {'SPECIALIZATION':<28} {'AVAILABILITY':<13} {'DISPATCHES':>10}"
    print(header)
    print("-" * len(header))
    for row in rows:
        print(
            f"{row['team_id']:<9} {row['name'][:29]:<30} {row['specialization'][:27]:<28} "
            f"{row['availability']:<13} {row['total_assignments']:>10}"
        )


def _print_analytics(manager: EmergencyManager) -> None:
    summary = manager.analytics_summary()
    rt = summary["response_time"]
    active_team = summary["most_active_team"]
    print("\n=== SAFEROUTE EMERGENCY ANALYTICS ===")
    print(
        f"Total Incidents     : {summary['total_incidents']} "
        f"(Resolved: {summary['resolved_incidents']} | Unresolved: {summary['unresolved_incidents']})"
    )
    print(f"Resolution Rate     : {summary['resolution_percentage']:.2f}%")
    print(
        f"Response Time (min) : mean={rt['mean']} | median={rt['median']} | "
        f"min={rt['min']} | max={rt['max']} | std={rt['std']}"
    )
    if active_team:
        print(
            f"Most Active Team    : {active_team['team_id']} — {active_team['name']} "
            f"({active_team['assignments']} assignments)"
        )
    print("\nTop 3 Incident Types:")
    for rank, item in enumerate(summary["top_incident_types"], start=1):
        print(f"  {rank}. {item['type']:<20} {item['count']} report(s)")
    print("\nHotspot Areas by Incident Frequency:")
    for row in summary["area_frequency"]:
        print(f"  - {row['area']:<18} {row['count']:>2} incident(s) ({row['percentage']:.1f}%)")
    print("\nSeverity Breakdown:")
    for level, count in summary["severity_breakdown"].items():
        print(f"  - {level:<10} {count}")


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    ran_any = any(
        [
            args.register_incident,
            args.list_incidents,
            args.list_teams,
            args.assign,
            args.analytics,
            args.export_reports is not None,
        ]
    )
    if not ran_any:
        parser.print_help()
        return 0

    store = DataStore(data_dir=Path(args.data_dir)) if args.data_dir else DataStore()
    manager = EmergencyManager(store=store)

    if args.register_incident:
        inc = manager.register_incident(_parse_incident_spec(args.register_incident))
        print(f"Registered {inc.incident_id}: {inc.incident_type} @ {inc.location} [{inc.severity}] ({inc.status})")

    if args.assign:
        inc_id, team_id = args.assign
        asg = manager.assign_team(inc_id, team_id)
        print(f"Dispatched {asg.team_id} -> {asg.incident_id} as {asg.assignment_id} ({asg.response_status})")

    if args.list_incidents:
        _print_incidents(manager, args.severity, args.unresolved_only, args.search)

    if args.list_teams:
        _print_teams(manager)

    if args.analytics:
        _print_analytics(manager)

    if args.export_reports is not None:
        written = export_all(manager, args.export_reports)
        print(f"\nExported {len(written)} report/data artifacts to '{args.export_reports}':")
        for name, path in written.items():
            print(f"  - {name:<26} -> {path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

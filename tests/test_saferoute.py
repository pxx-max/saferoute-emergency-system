"""Comprehensive unit and API integration tests for SafeRoute.

Covers all 4 functional modules, every Python course concept in ``saferoute_core``,
FastAPI serverless routes, CLI execution, and CSV/JSON persistence round-trips.
"""

from __future__ import annotations

import base64
import json
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

import api.index as api_module
import cli
from saferoute_core import analytics, charts, reports, validators
from saferoute_core.constants import INCIDENT_STATUSES, RESPONSE_STATUSES, SEVERITY_LEVELS
from saferoute_core.manager import EmergencyManager, NotFoundError
from saferoute_core.models import Assignment, Entity, Incident, ResponseTeam
from saferoute_core.storage import DataStore, VERCEL_DATA_DIR, resolve_data_dir
from saferoute_core.utils import AUDIT_TRAIL, make_id_generator, stream_unresolved_incidents


@pytest.fixture()
def manager(tmp_path: Path) -> EmergencyManager:
    """Fresh EmergencyManager seeded into an isolated temporary folder."""
    store = DataStore(data_dir=tmp_path / "saferoute_data")
    return EmergencyManager(store=store)


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """FastAPI TestClient wired to an isolated temporary DataStore."""
    data_dir = tmp_path / "api_data"
    monkeypatch.setenv("SAFEROUTE_DATA_DIR", str(data_dir))
    api_module._manager = EmergencyManager(store=DataStore(data_dir=data_dir))
    yield TestClient(api_module.app)
    api_module._manager = None


# ===================================================================== OOP & Core Concepts
class TestModelsAndPythonConcepts:
    def test_inheritance_and_encapsulation(self) -> None:
        inc = Incident("INC-101", "Fire", "Koramangala", "2026-12-20", "14:30", "Critical", description="Test fire")
        team = ResponseTeam("TEAM-10", "Alpha Rescue", "Fire & Rescue", "Available", "Koramangala")
        asg = Assignment("ASN-101", "INC-101", "TEAM-10")

        assert isinstance(inc, Entity)
        assert isinstance(team, Entity)
        assert isinstance(asg, Entity)
        assert inc.id == "INC-101"
        assert inc.is_open is True
        assert inc.severity_rank == 0

        with pytest.raises(ValueError):
            inc.severity = "Catastrophic"
        with pytest.raises(ValueError):
            inc.date = "2026-02-30"
        with pytest.raises(ValueError):
            inc.time = "25:00"
        with pytest.raises(ValueError):
            team.availability = "OnBreak"

    def test_closure_id_generator_and_sync(self) -> None:
        gen = make_id_generator("INC", start=1, width=3)
        assert gen.peek() == "INC-001"
        assert gen() == "INC-001"
        assert gen() == "INC-002"
        gen.sync(["INC-005", "INC-019", "TEAM-99"])
        assert gen() == "INC-020"

    def test_generator_streams_unresolved_by_severity(self, manager: EmergencyManager) -> None:
        gen = stream_unresolved_incidents(manager.incidents.values())
        first_two = [next(gen), next(gen)]
        assert all(i.is_open for i in first_two)
        assert first_two[0].severity == "Critical"
        assert first_two[0].severity_rank <= first_two[1].severity_rank

    def test_tuple_set_dict_list_structures(self, manager: EmergencyManager) -> None:
        assert isinstance(SEVERITY_LEVELS, tuple)
        assert isinstance(INCIDENT_STATUSES, tuple)
        assert isinstance(RESPONSE_STATUSES, tuple)
        assert isinstance(manager.incidents, dict)
        assert isinstance(manager.assignments, list)
        assert isinstance(manager.areas, set)
        assert {"Electronic City", "Koramangala", "Whitefield", "Indiranagar", "MG Road", "Hebbal"} <= manager.areas
        assert isinstance(manager.severity_summary(), tuple)

    def test_regex_validators_and_search(self) -> None:
        assert validators.validate_incident_id("inc-009") == "INC-009"
        assert validators.validate_team_id("team-04") == "TEAM-04"
        with pytest.raises(ValueError):
            validators.validate_incident_id("INC-9")
        with pytest.raises(ValueError):
            validators.validate_team_id("T-04")
        assert validators.regex_search("fire|gas", "Gas Leak") is True
        # Invalid regex falls back safely to literal matching
        assert validators.regex_search("[unclosed", "has [unclosed bracket") is True


# ===================================================================== Module A: Incidents
class TestIncidentManagement:
    def test_register_auto_id_and_custom_id(self, manager: EmergencyManager) -> None:
        before = len(manager.incidents)
        AUDIT_TRAIL.clear()
        created = manager.register_incident(
            {
                "incident_type": "Chemical Spill",
                "location": "Whitefield",
                "date": "2026-12-23",
                "time": "10:15",
                "severity": "Critical",
                "description": "Solvent drum leak in industrial bay.",
            }
        )
        assert created.incident_id == "INC-019"
        assert len(manager.incidents) == before + 1
        assert any(entry["action"] == "register_incident" for entry in AUDIT_TRAIL)

        with pytest.raises(ValueError, match="already exists"):
            manager.register_incident(
                {
                    "incident_id": "INC-019",
                    "incident_type": "Fire",
                    "location": "Hebbal",
                    "severity": "Low",
                }
            )

    def test_search_filter_categorize_and_update(self, manager: EmergencyManager) -> None:
        regex_hits = manager.search_incidents(r"^INC-00[1-3]$", field="id", use_regex=True)
        assert {i.incident_id for i in regex_hits} == {"INC-001", "INC-002", "INC-003"}

        type_hits = manager.search_incidents("fire|flood", field="type", use_regex=True)
        assert all(i.incident_type in {"Fire", "Flood"} for i in type_hits)

        open_only = manager.list_incidents(unresolved_only=True)
        assert all(i.status != "Resolved" for i in open_only)

        grouped = manager.categorize_by_severity()
        assert set(grouped.keys()) == set(SEVERITY_LEVELS)
        assert sum(len(v) for v in grouped.values()) == len(manager.incidents)

        updated = manager.update_incident("INC-012", {"severity": "Critical", "description": "Escalated water level"})
        assert updated.severity == "Critical"
        assert updated.description == "Escalated water level"


# ===================================================================== Module B: Teams & Dispatch
class TestTeamManagementAndDispatch:
    def test_register_team_and_verify_availability(self, manager: EmergencyManager) -> None:
        team = manager.register_team(
            {
                "name": "Rapid Medical Bike Unit",
                "specialization": "Medical",
                "availability": "Available",
                "base_location": "Jayanagar",
            }
        )
        assert team.team_id == "TEAM-07"
        check = manager.check_availability("TEAM-07")
        assert check["can_dispatch"] is True

        busy_check = manager.check_availability("TEAM-01")
        assert busy_check["can_dispatch"] is False
        assert busy_check["availability"] == "Busy"

    def test_prevent_assigning_unavailable_teams(self, manager: EmergencyManager) -> None:
        # TEAM-01 is Busy in seed data; TEAM-05 is Offline in seed data
        with pytest.raises(ValueError, match="Busy"):
            manager.assign_team("INC-012", "TEAM-01")
        with pytest.raises(ValueError, match="Offline"):
            manager.assign_team("INC-012", "TEAM-05")

    def test_full_dispatch_to_resolution_lifecycle(self, manager: EmergencyManager) -> None:
        # TEAM-02 is Available, INC-017 is Unresolved Critical Medical
        assignment = manager.assign_team("INC-017", "TEAM-02", notes="ALS ambulance dispatched")
        assert assignment.response_status == "Dispatched"
        assert manager.get_team("TEAM-02").availability == "Busy"
        assert manager.get_incident("INC-017").status == "Dispatched"

        # Cannot re-dispatch TEAM-02 while Busy
        with pytest.raises(ValueError, match="Busy"):
            manager.assign_team("INC-012", "TEAM-02")

        # Advance Dispatched -> En Route -> On-Scene -> Resolved
        manager.update_response_status(assignment.assignment_id, "En Route")
        assert manager.get_incident("INC-017").status == "In Progress"
        manager.update_response_status(assignment.assignment_id, "On-Scene")

        # Cannot move backwards
        with pytest.raises(ValueError):
            manager.update_response_status(assignment.assignment_id, "Dispatched")

        resolved = manager.update_response_status(assignment.assignment_id, "Resolved", resolution_time=19.5)
        assert resolved.response_status == "Resolved"
        assert resolved.resolution_time == 19.5
        assert manager.get_incident("INC-017").status == "Resolved"
        assert manager.get_incident("INC-017").resolution_time == 19.5
        assert manager.get_team("TEAM-02").availability == "Available"


# ===================================================================== Module C: Analytics & Charts
class TestAnalyticsAndCharts:
    def test_analytics_accuracy_and_numpy_stats(self, manager: EmergencyManager) -> None:
        summary = manager.analytics_summary()
        assert summary["total_incidents"] == 18
        assert summary["resolved_incidents"] == 11
        assert summary["unresolved_incidents"] == 7
        assert summary["resolution_percentage"] == round(11 / 18 * 100, 2)

        # Verify NumPy calculations match exact resolved times in seed data
        expected_times = [42, 18, 35, 95, 27, 30, 22, 120, 55, 28, 15]
        arr = np.array(expected_times, dtype=float)
        rt = summary["response_time"]
        assert rt["count"] == 11
        assert rt["mean"] == round(float(np.mean(arr)), 2)
        assert rt["min"] == 15.0
        assert rt["max"] == 120.0
        assert rt["std"] == round(float(np.std(arr)), 2)

        # TEAM-03 has 4 dispatches in seed data (ASN-003, ASN-006, ASN-010, ASN-013)
        assert summary["most_active_team"]["team_id"] == "TEAM-03"
        assert summary["most_active_team"]["assignments"] == 4
        assert len(summary["top_incident_types"]) == 3
        assert summary["hotspot_area"]["area"] == "Electronic City"
        assert summary["hotspot_area"]["count"] == 4

    def test_empty_dataset_safety_and_charts(self) -> None:
        assert analytics.response_time_stats([])["mean"] == 0.0
        assert analytics.highest_frequency_area([]) is None
        assert analytics.most_active_team([]) is None
        assert analytics.resolution_percentage([]) == 0.0

        rendered = charts.render_all_charts([], [], [])
        assert set(rendered.keys()) == {"top_types", "area_frequency", "response_time", "severity", "team_performance"}
        for b64 in rendered.values():
            raw = base64.b64decode(b64)
            assert raw[:8] == b"\x89PNG\r\n\x1a\n"


# ===================================================================== Module D: Persistence, Reports & Vercel
class TestStorageReportsAndCli:
    def test_csv_json_round_trip_and_import(self, tmp_path: Path) -> None:
        dir_a = tmp_path / "a"
        mgr_a = EmergencyManager(store=DataStore(data_dir=dir_a))
        mgr_a.register_incident(
            {
                "incident_id": "INC-777",
                "incident_type": "Flood",
                "location": "Yelahanka",
                "date": "2026-12-23",
                "time": "06:15",
                "severity": "High",
                "description": "Underpass flooded.",
            }
        )
        mgr_a.save()

        # Reload into a second manager instance reading from the same files
        mgr_b = EmergencyManager(store=DataStore(data_dir=dir_a))
        assert "INC-777" in mgr_b.incidents
        assert mgr_b.get_incident("INC-777").location == "Yelahanka"

        # Import exported CSV/JSON into a third manager
        csv_text = (dir_a / "incidents.csv").read_text(encoding="utf-8")
        asg_text = (dir_a / "assignments.json").read_text(encoding="utf-8")
        mgr_c = EmergencyManager(store=DataStore(data_dir=tmp_path / "c"))
        counts = mgr_c.import_records(incidents_csv=csv_text, assignments_json=asg_text)
        assert counts["incidents"] == 19
        assert "INC-777" in mgr_c.incidents

    def test_vercel_storage_path_resolution(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("SAFEROUTE_DATA_DIR", raising=False)
        monkeypatch.setenv("VERCEL", "1")
        assert resolve_data_dir() == VERCEL_DATA_DIR

    def test_reports_and_cli_execution(self, tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
        data_dir = tmp_path / "cli_data"
        out_dir = tmp_path / "cli_exports"
        rc = cli.main(
            [
                "--data-dir",
                str(data_dir),
                "--register-incident",
                "Fire,Hebbal,High,Dry grass fire near ring road",
                "--list-incidents",
                "--unresolved-only",
                "--analytics",
                "--export-reports",
                str(out_dir),
            ]
        )
        assert rc == 0
        out = capsys.readouterr().out
        assert "Registered INC-019" in out
        assert "SAFEROUTE EMERGENCY ANALYTICS" in out
        assert (out_dir / "area_report.csv").exists()
        assert (out_dir / "performance_report.html").exists()
        assert (out_dir / "incidents.csv").exists()
        assert (out_dir / "assignments.json").exists()


# ===================================================================== FastAPI Integration
class TestFastApiEndpoints:
    def test_health_incidents_teams_analytics_and_400_guard(self, client: TestClient) -> None:
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        # List & search incidents
        res = client.get("/api/incidents", params={"unresolved_only": True})
        assert res.status_code == 200
        assert all(row["status"] != "Resolved" for row in res.json())

        # Create incident
        created = client.post(
            "/api/incidents",
            json={
                "incident_type": "Gas Leak",
                "location": "MG Road",
                "date": "2026-12-23",
                "time": "09:10",
                "severity": "High",
                "description": "Commercial kitchen valve leak",
            },
        )
        assert created.status_code == 201
        new_id = created.json()["incident_id"]

        # Assigning Busy TEAM-01 must return HTTP 400
        blocked = client.post("/api/assignments", json={"incident_id": new_id, "team_id": "TEAM-01"})
        assert blocked.status_code == 400
        assert "Busy" in blocked.json()["detail"]

        # Assigning Available TEAM-04 succeeds (201)
        dispatched = client.post("/api/assignments", json={"incident_id": new_id, "team_id": "TEAM-04"})
        assert dispatched.status_code == 201
        asn_id = dispatched.json()["assignment"]["assignment_id"]

        # Resolve assignment and verify analytics + reports + charts
        resolved = client.put(
            f"/api/assignments/{asn_id}/status",
            json={"response_status": "Resolved", "resolution_time": 24},
        )
        assert resolved.status_code == 200
        assert resolved.json()["team"]["availability"] == "Available"

        analytics_res = client.get("/api/analytics")
        assert analytics_res.status_code == 200
        assert analytics_res.json()["total_incidents"] == 19

        charts_res = client.get("/api/analytics/charts")
        assert charts_res.status_code == 200
        assert "top_types" in charts_res.json()["charts"]

        area_csv = client.get("/api/reports/area", params={"format": "csv"})
        assert area_csv.status_code == 200
        assert "Electronic City" in area_csv.text

        perf_json = client.get("/api/reports/performance")
        assert perf_json.status_code == 200
        assert len(perf_json.json()["teams"]) == 6

        exp_csv = client.get("/api/export/incidents.csv")
        assert exp_csv.status_code == 200
        assert new_id in exp_csv.text

        exp_asg = client.get("/api/export/assignments.json")
        assert exp_asg.status_code == 200
        assert any(a["assignment_id"] == asn_id for a in json.loads(exp_asg.text))

        missing = client.get("/api/incidents/INC-999")
        assert missing.status_code == 404

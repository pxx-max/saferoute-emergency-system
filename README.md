# SafeRoute — Emergency Response & Incident Management System

**Problem Statement 16:** Complete full-stack emergency response platform combining:
1. **Responsive 3D Tactical Landing Page (`/`)**: Built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **React Three Fiber** (`@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`), and **GSAP ScrollTrigger** (4 camera keyframes, 3 interactive 3D telemetry hotspots, right-docked frosted glassmorphic inspector drawer, `prefers-reduced-motion` support, and persistent **Lite / Static Mode** 2D tactical blueprint fallback).
2. **Full-Stack Command Center (`/dashboard`) + Python FastAPI Serverless Backend (`api/index.py` + `saferoute_core/`)**: Implements all 4 SafeRoute functional modules (Incident Management, Emergency Team Management, Emergency Analytics, Reports & Data Management).

---

## Repository Structure

```text
saferoute-emergency-system/
├── api/
│   └── index.py                  # FastAPI serverless entry point (/api/* via vercel.json)
├── saferoute_core/               # Modular Python domain & analytics package
│   ├── constants.py              # Immutable tuple enums & Bengaluru coordinates
│   ├── validators.py             # Regex validation & regex search (with doctests)
│   ├── models.py                 # OOP hierarchy: Entity -> Incident, ResponseTeam, Assignment
│   ├── utils.py                  # @audit_log, @require_available_team, closure ID gen, generator
│   ├── storage.py                # CSV/JSON I/O (./data locally, /tmp/saferoute_data on Vercel)
│   ├── manager.py                # EmergencyManager facade (dict/list/tuple/set structures)
│   ├── analytics.py              # filter/map/reduce/zip/comprehensions + NumPy stats (with doctests)
│   ├── charts.py                 # Lightweight NumPy-backed vector SVG chart engine
│   └── reports.py                # Area-wise & Performance reports (CSV / JSON / printable HTML)
├── data/
│   ├── incidents.csv             # 18 realistic Bengaluru seed incidents
│   ├── teams.json                # 6 specialized emergency response teams
│   └── assignments.json          # 13 historical & active dispatch assignments
├── src/
│   ├── app/
│   │   ├── page.tsx              # 3D Tactical City Grid Landing Page (GSAP ScrollTrigger)
│   │   └── dashboard/page.tsx    # Full-Stack SafeRoute Command Center (/dashboard)
│   ├── components/
│   │   ├── three/                # SafeRouteCanvas, SafeRouteScene, CameraRig, Hotspots, InspectorDrawer, StaticFallback
│   │   └── ...                   # DashboardApp, OverviewTab, IncidentsTab, TeamsTab, AnalyticsTab, ReportsTab, DispatchModal
│   └── lib/                      # TypeScript interfaces & API client
├── tests/
│   └── test_saferoute.py         # Comprehensive pytest unit & FastAPI integration suite
├── cli.py                        # Terminal argparse CLI tool
├── vercel.json                   # Routes /api/(.*) -> /api/index.py & bundles data/ + saferoute_core/
└── requirements.txt              # Lean Vercel serverless Python bundle (fastapi, numpy, pytest)
```

---

## Local Verification & Commands

```bash
# 1. Python tests, doctests & CLI
.venv/bin/pytest -v
.venv/bin/python -m doctest saferoute_core/validators.py saferoute_core/analytics.py -v
.venv/bin/python cli.py --help
.venv/bin/python cli.py --analytics

# 2. Local full-stack dev servers
.venv/bin/uvicorn api.index:app --reload --port 8000
npm run dev      # http://localhost:3000 (3D landing) & http://localhost:3000/dashboard (Command Center)
npm run build    # Production Next.js + TypeScript verification
```

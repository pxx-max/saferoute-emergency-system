# SafeRoute — Emergency Response & Incident Management System

**Problem Statement 16:** Full-stack tactical emergency response & incident management platform combining a modular **Python 3.12+ / FastAPI** serverless backend (with **NumPy** & headless **Matplotlib** analytics) and a **Next.js (App Router) + React + Tailwind CSS** command-center dashboard, engineered for one-click **Vercel** deployment.

---

## 1. Architecture & Repository Layout

```text
saferoute-emergency-system/
├── api/
│   └── index.py              # FastAPI serverless entry point (/api/* via vercel.json)
├── saferoute_core/           # Modular Python domain & analytics package
│   ├── constants.py          # Immutable tuple enums & Bengaluru (lat, lon) coordinates
│   ├── validators.py         # Regex validation & regex search (with doctests)
│   ├── models.py             # OOP hierarchy: Entity -> Incident, ResponseTeam, Assignment
│   ├── utils.py              # @audit_log, @require_available_team, closure ID gen, generator
│   ├── storage.py            # CSV/JSON persistence (./data locally, /tmp/saferoute_data on Vercel)
│   ├── manager.py            # EmergencyManager facade (dict/list/tuple/set structures)
│   ├── analytics.py          # filter/map/reduce/zip/comprehensions + NumPy stats (with doctests)
│   ├── charts.py             # Headless Matplotlib (Agg) PNG chart renderers
│   └── reports.py            # Area-wise & Performance reports (CSV / JSON / printable HTML)
├── data/
│   ├── incidents.csv         # 18 realistic Bengaluru seed incidents
│   ├── teams.json            # 6 specialized emergency response teams
│   └── assignments.json      # 13 historical & active dispatch assignments
├── src/
│   ├── app/                  # Next.js App Router layout, styling, and main dashboard
│   ├── components/           # Overview, Incidents, Response Teams, Analytics, Reports, DispatchModal
│   └── lib/                  # TypeScript interfaces & API helpers
├── tests/
│   └── test_saferoute.py     # Comprehensive pytest suite (OOP, modules A-D, CLI, FastAPI)
├── cli.py                    # Terminal argparse CLI tool
├── vercel.json               # Routes /api/(.*) -> /api/index.py & bundles data/ + saferoute_core/
└── requirements.txt          # Lean Vercel serverless Python bundle
```

---

## 2. Python Concepts Implemented in `saferoute_core/`

| Concept | Implementation |
| --- | --- |
| **OOP & Inheritance** | `Entity` base class (`models.py`) inherited by `Incident`, `ResponseTeam`, and `Assignment` with `@property` getters/setters and strict encapsulation. |
| **Data Structures** | `dict` for O(1) ID lookups, `list` for chronological assignments, `tuple` for immutable enums/coordinates/summaries, `set` for unique areas/types/specializations (`manager.py`). |
| **Functional Programming** | `filter()` + `lambda`, `map()` + `lambda`, `functools.reduce()`, `zip()`, list/dict comprehensions, and `min()`/`max()` with `key=` and `default=` (`analytics.py`). |
| **Closures, Decorators & Generators** | `make_id_generator()` closure (`nonlocal`), `@audit_log` & `@require_available_team` decorators, and `stream_unresolved_incidents()` generator (`yield`) (`utils.py`). |
| **Regex Validation** | Pre-compiled `re` validators for `INC-XXX`, `TEAM-XX`, `YYYY-MM-DD`, `HH:MM`, and case-insensitive regex search (`validators.py`). |
| **File Handling** | `csv.DictReader` / `csv.DictWriter` for `incidents.csv` and `json.load` / `json.dump(..., indent=4)` for `teams.json` & `assignments.json` (`storage.py`). |
| **NumPy & Matplotlib** | `np.mean`, `np.std`, `np.min`, `np.max`, `np.median` (`analytics.py`) and headless `matplotlib.use("Agg")` PNG charts (`charts.py`). |
| **CLI & Testing** | `argparse` CLI (`cli.py`), embedded `doctest` suites, and `pytest` unit + FastAPI endpoint tests (`tests/test_saferoute.py`). |

---

## 3. Running Locally

### Python Backend, Tests & CLI

```bash
# Activate virtual environment & install dependencies
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt

# Run unit tests & doctests
pytest -v
python -m doctest saferoute_core/validators.py saferoute_core/analytics.py -v

# Demonstrate via CLI
python cli.py --help
python cli.py --list-incidents --unresolved-only
python cli.py --analytics
python cli.py --export-reports ./exports

# Start FastAPI server on port 8000
uvicorn api.index:app --reload --port 8000
```

### Next.js Frontend

```bash
npm install
npm run dev     # Opens http://localhost:3000 and proxies /api/* to http://127.0.0.1:8000
npm run build   # Production build check
```

---

## 4. Vercel Deployment

- `vercel.json` routes `/api/(.*)` to `api/index.py` and bundles `data/**` and `saferoute_core/**`.
- When `VERCEL` is set in the environment, `DataStore` automatically copies seed files from `./data/` into `/tmp/saferoute_data/` so incidents, dispatches, status updates, exports, and file imports work seamlessly on Vercel's read-only serverless filesystem.

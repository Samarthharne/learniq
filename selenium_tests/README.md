# learnIQ – Selenium Browser Test Suite

Real-time, visible Chrome browser tests for the full learnIQ stack.  
ChromeDriver is **downloaded automatically at runtime** via `webdriver-manager`.

---

## Architecture

```
selenium_tests/
├── conftest.py               Session fixtures, ChromeDriver bootstrap, auth helpers
├── pytest.ini                Pytest config, markers, report output
├── requirements.txt          Python deps (selenium, webdriver-manager, faker …)
├── run_tests.sh              One-shot bootstrap & run script
├── .env.example              Environment template  →  copy to .env
│
├── pages/                    Page Object Model (POM)
│   ├── base_page.py          Shared driver wrappers (click, type, wait, screenshot)
│   ├── home_page.py          Landing page ( / )
│   ├── login_page.py         /login
│   ├── signup_page.py        /signup
│   ├── dashboard_page.py     /dashboard  (teacher + student views)
│   └── solve_page.py         /solve/:id  (Monaco editor + run/submit)
│
├── tests/
│   ├── test_home.py          Landing page smoke tests
│   ├── test_auth.py          Registration, login, logout, token persistence
│   ├── test_dashboard_teacher.py   Teacher classroom/batch/assignment CRUD
│   ├── test_dashboard_student.py   Student enrollment + dashboard view
│   ├── test_assignment_flow.py     End-to-end assignment → solve flow
│   ├── test_navigation.py    Route protection, deep links, browser history
│   └── test_ui_components.py Form a11y, error banners, loading states
│
├── utils/
│   └── helpers.py            Data factories, ApiClient, WaitFor, retry, screenshots
│
└── reports/                  Auto-generated (gitignored)
    ├── test_report.html
    └── screenshots/
```

---

## Prerequisites

| Requirement | Version |
|---|---|
| Python | 3.10+ |
| Google Chrome | any recent stable |
| learnIQ stack running | frontend on :3000, backend on :8001 |

> **ChromeDriver is installed automatically** — no manual download needed.

---

## Quick Start

### 1. Start the learnIQ stack

```bash
# From the repo root:
./run_all.sh
# or
docker compose -f docker-compose.prod.yml up -d
```

### 2. Run all tests (headed Chrome — you'll see the browser)

```bash
cd selenium_tests
./run_tests.sh
```

### 3. Run specific subsets

```bash
# Smoke tests only (fast, ~2 min)
./run_tests.sh -m smoke

# Auth tests only
./run_tests.sh -m auth

# Teacher dashboard tests
./run_tests.sh -m teacher

# Student dashboard tests
./run_tests.sh -m student

# Full end-to-end assignment flow
./run_tests.sh -m e2e

# Headless (no visible window)
./run_tests.sh --headless

# Single test by keyword
./run_tests.sh -k test_login_success_student

# Dry run — list what would execute
./run_tests.sh --collect-only
```

### 4. Run without the shell script (manual)

```bash
cd selenium_tests
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest                        # headed, all tests
pytest --headless             # headless
pytest -m smoke -v            # verbose smoke
```

---

## Test Markers

| Marker | Coverage area |
|---|---|
| `smoke` | Fast browser smoke tests |
| `auth` | Login, signup, logout, token |
| `dashboard` | Dashboard renders + stats |
| `teacher` | Teacher classroom/batch/assignment CRUD |
| `student` | Student enrollment, enrolled view |
| `assignment` | Assignment visibility + solve page |
| `e2e` | Full workflow (teacher creates → student solves) |
| `slow` | Tests with live code execution (>10 s) |

---

## Environment Variables

Copy `.env.example` → `.env` and adjust:

```env
FRONTEND_URL=http://localhost:3000
BACKEND_URL=http://localhost:8001
HEADLESS=0   # set to 1 for CI/headless
```

---

## Reports

After each run an HTML report is written to `reports/test_report.html`.  
On any test failure a screenshot is saved to `reports/screenshots/FAILED_<testname>_<timestamp>.png`.

---

## How It Works

1. **ChromeDriver bootstrap** — `webdriver-manager` detects the installed Chrome version and downloads the matching driver, caching it in `~/.wdm/`.
2. **Fixture hierarchy** — session-scoped driver re-used across compatible tests; `isolated_driver` creates a fresh browser per test where state isolation is critical.
3. **Auth shortcuts** — seeded users are created via the REST API and their JWT is injected directly into `localStorage`, bypassing the UI login form for speed.
4. **Dynamic data** — every `email`, `classroom name`, and `assignment title` is generated with a UUID suffix, making tests independent and repeatable.
5. **Explicit waits** — zero `time.sleep` calls in production paths; all synchronisation uses `WebDriverWait` with configurable timeouts.
6. **Screenshots on failure** — `pytest_runtest_makereport` hook captures a full-page screenshot for every failing test automatically.

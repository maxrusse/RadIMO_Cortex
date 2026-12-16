# RadIMO Cortex

**Intelligent radiology workload orchestration**

RadIMO Cortex gives radiology teams one operational view for distributing work across CT, MR, and X-ray. It combines the daily schedule, modality and skill coverage, shift availability, gaps, and current load so the next assignment can be made with the relevant context visible.

Cortex supports organisational workload coordination, not image interpretation, reporting, diagnosis, treatment decisions, or patient-specific medical prioritisation. The responsible team retains control of assignment rules, clinical work and manual fallback procedures.

**Product presentation:** [RadIMO Cortex on GitHub Pages](https://maxrusse.github.io/RadIMO_Cortex/)

**Repository:** [github.com/maxrusse/RadIMO_Cortex](https://github.com/maxrusse/RadIMO_Cortex)

**Evaluation:** Free internal evaluation and limited on-premises pilots are available under the [EULA](static/EULA.txt). See [deployment options](docs/DEPLOYMENT.md) for local evaluation and isolated hosted demo concepts.

---

## What Cortex helps the team do

- **Assign the next case:** use modality- or skill-centred controls with current availability and configurable routing rules.
- **Keep distribution understandable:** combine work-hour-adjusted balancing, weights, specialist-only routes, and live load views.
- **Adapt to the real day:** record gaps, meetings, sickness, coverage changes, and manual corrections without losing the underlying schedule.
- **Prepare future days safely:** stage multiple future workdays separately from today’s live assignments.
- **Review the operating picture:** inspect the timetable, worker load, skill matrix, weights, files, logs, and readiness status.

**Key capabilities:**
- Real-time worker assignment with automatic load balancing
- Skill-based routing with configurable exclusion rules
- Dynamic shift handling with work-hour-adjusted balancing
- Two UI modes: by modality or by skill
- Two-level fallback for high availability
- Master CSV integration for monthly schedule management
- Admin system for skills, live-day changes, multiday planning, corrections, weights, files, logs, and settings
- Worker skill roster admin portal with matrix-based management
- GAP handling (split shifts) for meetings and boards
- Smart skill filtering on planning and Schedule views
- Special tasks for custom sub-workflows with separate tracking
- Recurring synthetic shift workers defined in config for summary roles
- Shared timeline rendering for timetable + prep/change pages

---

## Quick Start

### Installation

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp config.demo.yaml config.yaml  # First checkout only; set live credentials locally
.venv/bin/python scripts/ops_check.py  # Check system readiness
.venv/bin/flask --app app run --debug  # Start application
```

Optional development fixtures write into ignored runtime folders. Run them only
when it is safe to replace local schedule, roster, and weight state:

```bash
.venv/bin/python scripts/gen_test_data.py --scenario all
.venv/bin/python scripts/apply_demo_data.py --no-load
```

For manual testing with admin protection enabled, sign in, rebuild Today from the demo CSV and reset the desired staged day in Planning. See [test data](docs/TEST_DATA.md). The debug server is for local development only. Screenshot capture is a separate, destructive demo workflow; see [SCREENSHOTS.md](docs/SCREENSHOTS.md).

### Access Points

**Operational pages (access-protected if enabled):**
| Page | URL | Description |
|------|-----|-------------|
| Live | `/` | Assignment by modality (CT/MR/X-ray) |
| Skill View | `/by-skill` | Assignment by skill (Notfall, CVT, MDH, etc.) |
| Schedule | `/timetable` | Visualize shifts, gaps, and filters |

If basic access protection is enabled, users authenticate via `/access-login` before reaching the operational pages.
Admin pages require a session via `/login` when `admin_access_protection_enabled` is true.

**Admin and Sysadmin pages:**
| Page | URL | Description |
|------|-----|-------------|
| Today | `/prep-today` | Edit the current live schedule; rebuild today from CSV |
| Planning | `/prep-tomorrow` | Prepare staged future workdays |
| Workload | `/worker-load` | People (balance, details, corrections), Day overview, Log |
| Skills | `/skill-roster` | Edit worker skills |
| Weights | `/button-weights` | Configure button and special-task weights |
| Import | `/upload` | Upload Master CSV |
| Files & backups | `/admin/files` | Sysadmin: managed files, staged days, restore |
| System status | `/admin/tools` | Sysadmin: readiness, log signal, app reload |
| Logs / Settings | `/admin/logs`, `/admin/settings` | Sysadmin: diagnostics and configuration |

The primary admin navigation contains Live, Schedule, Today, Planning, and
Workload. The **Administration** menu groups Skills and Weights, Import and
Files & backups, and System status, Logs, and Settings.
Sysadmin access uses a separate shared password; logs require Sysadmin access even when admin protection is disabled.

---

## Core Workflow

Master CSV (current source file)
    ↓
Upload via /upload (Master CSV)
    ↓
Rebuild today from CSV (live) or Planning reset day (staged)
    ↓
Config-driven parsing (medweb_mapping rules)
    ↓
Apply worker_skill_roster overrides
    ↓
Build working_hours_df per modality
    ↓
Real-time assignment with load balancing

---

## Key Features

### Smart Load Balancing
- **Skill-based routing** with configurable exclusion rules
- **Work-hour adjusted ratios** ensure fair distribution
- **Two-level fallback** system for high availability
- See [CONFIGURATION.md](docs/CONFIGURATION.md) for routing details

### Skill System
| Value | Name | Behavior |
|-------|------|----------|
| **w** | Weighted | Assisted/learning worker - uses additional W modifier stream |
| **1** | Active | Primary routing - actively performs this skill (shift load modifier applies) |
| **0** | Passive | Fallback only - can help if needed |
| **-1** | Excluded | Never assigned - cannot do this skill |

### Weighting System
Assignments are weighted by:
- **Skill weight**: e.g., Notfall=1.1, Privat=1.2
- **Modality factor**: e.g., MR=1.2, X-ray=0.33
- **Shift load modifier**: Per-shift multiplier from schedule rows (applied to all assignments)
- **Weighted modifier**: Worker-level multiplier for `w` assignments
- **Skill×Modality overrides**: Custom weights for specific combinations

Where each control lives:
- **Shift load modifier**: `/prep-today` and `/prep-tomorrow` (Change/Prep pages)
- **W modifier**: `/skill-roster` (Skills page)
- **Skill×Modality matrix**: `/button-weights` (Weights page)

### Admin Pages
1. **Workload** (`/worker-load`) - People with deviation from median and inline corrections, Day overview, Log
2. **Today / Planning** (`/prep-today`, `/prep-tomorrow`) - Live edits and multiday staged planning with coverage gaps
3. **Skills / Weights** (`/skill-roster`, `/button-weights`) - Worker capabilities and routing weights
4. **Import / Files & backups / System status** (`/upload`, `/admin/files`, `/admin/tools`) - Source data and operations

### Navigation & UI Features

**Cortex layout** - Unified navigation across all pages:
- **Live** (`/`) - Main assignment view by modality
- **Skill View** (`/by-skill`) - Main assignment view by skill
- **Schedule** (`/timetable`) - Visual timeline of shifts and gaps
- **Today** (`/prep-today`) - Live edits for the current day
- **Planning** (`/prep-tomorrow`) - Staged edits for selected future workdays
- **Workload** (`/worker-load`) - Balance, details, corrections, day overview and log
- **Administration menu** - Skills, Weights, Import, Files & backups, System status, Logs, and Settings

On **Live**, check the selected tab and the repeated modality watermark before
assigning work. A star with a down arrow opens the radiologist chooser. A star
on its own requests a strict assignment immediately.

**Today** uses a green Live strip. **Planning** uses an amber strip with the
target date. On desktop, the shift editor shows two shifts side by side so
you can compare times and skills before saving.

### Master CSV Semantics

- Uploading a new Master CSV updates only the stored source file.
- It does **not** overwrite an already staged Planning snapshot.
- To refresh staged data from a newly uploaded CSV, run Planning again for the selected target date.
- **Today → Rebuild today from CSV** rebuilds only the current live day from the current Master CSV and resets counters.

---

## Project Structure

```
RadIMO_Cortex/
├── app.py                      # Main entry point (Flask app)
├── routes.py                   # Route and API definitions
├── balancer.py                 # Load balancing logic
├── config.py                   # Config loader and normalization
├── config.demo.yaml            # Tracked template with non-secret demo values
├── config.yaml                 # Ignored local runtime configuration copied from the template
├── requirements.txt            # Python dependencies
├── gunicorn_config.py          # Gunicorn server configuration
├── data/                       # Persistent data files (auto-created)
│   ├── worker_skill_roster.json  # Worker skill roster
│   ├── button_weights.json       # Button weights for skills/special tasks
│   ├── fairness_state.json       # Application state persistence
│   └── backups/                  # Rotated roster and weight backups
│       ├── worker_skill_roster_*.json
│       └── button_weights_*.json
├── uploads/                    # Runtime schedule data
│   └── backups/                # Schedule backups (staged/live/scheduled)
├── logs/                       # Application logs and usage stats
│   ├── selection.log           # Assignment + system log
│   └── usage_stats/            # Usage logging exports
│       └── usage_stats.csv     # Daily usage rows (wide format)
├── data_manager/               # Data handling and state management
│   ├── __init__.py              # Initialized shared state only
│   ├── csv_parser.py            # CSV parsing utilities
│   ├── file_ops.py              # File handling helpers
│   ├── json_manager.py          # Centralized JSON file management
│   ├── schedule_crud.py         # Atomic row, worker-plan, and gap-batch updates
│   ├── scheduled_tasks.py       # Scheduled jobs and timers
│   ├── state_persistence.py     # Save/load system state
│   └── worker_management.py     # Worker roster management
├── lib/                        # Library modules
│   ├── utils.py                # Utility functions and logging
│   └── usage_logger.py         # Usage tracking
├── scripts/                    # Development and utility scripts
│   ├── ops_check.py            # Readiness checks
│   ├── gen_test_data.py        # Scenario generator for deterministic test data
│   ├── apply_demo_data.py      # Replaces local runtime state with demo data
│   ├── capture_screenshots.py  # Playwright screenshot packs
│   ├── replay_distribution_day.py
│   ├── simulate_distribution_counterfactual.py
│   └── generate_worker_team_plot.py
├── test_data/                  # Test and demo data
│   ├── demo/                   # Shared demo fixtures (e.g. button weights)
│   └── generated/              # Scenario-generated deterministic fixtures
├── templates/                  # HTML templates (Admin pages aligned to Prep)
├── static/                     # CSS, JS, assets
│   ├── EULA.txt                 # Licensing terms
│   └── verfahrensverzeichniss.txt # GDPR documentation template (German)
└── docs/                       # Documentation
    ├── ADMIN_GUIDE.md          # Admin pages guide
    ├── API.md                  # API endpoints
    ├── CONFIGURATION.md        # Config reference (incl. special tasks)
    ├── INSTALL_UBUNTU.md       # Ubuntu installation and service setup
    ├── SCREENSHOTS.md          # Screenshot generation for training docs
    ├── USAGE_LOGGING.md        # Usage logging documentation
    ├── DEPLOYMENT.md           # Evaluation and hosted demo concepts
    └── WORKFLOW.md             # Master CSV workflow guide
```

---

## Documentation

| Document | Description |
|----------|-------------|
| [WORKFLOW.md](docs/WORKFLOW.md) | Medweb CSV workflow, upload strategies |
| [CONFIGURATION.md](docs/CONFIGURATION.md) | Full config.yaml reference |
| [API.md](docs/API.md) | REST API endpoints |
| [ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md) | Admin pages and skill roster |
| [INSTALL_UBUNTU.md](docs/INSTALL_UBUNTU.md) | Ubuntu server installation and intranet deployment guide |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Evaluation, hosted demo and future identity integration |
| [CHANGE_HISTORY.md](docs/CHANGE_HISTORY.md) | Change audit and retention |
| [USAGE_LOGGING.md](docs/USAGE_LOGGING.md) | Usage statistics and export workflow |
| [TEST_DATA.md](docs/TEST_DATA.md) | Scenario-based generated test data workflow |
| [SCREENSHOTS.md](docs/SCREENSHOTS.md) | Training screenshot workflow and scene catalog |

---

## Operational Checks

Run system health checks:

```bash
python scripts/ops_check.py
```

Validates: config file, admin password, upload folder, modalities, skills, medweb mapping rules.

---

## Tests

Run the regression suite from the repository root in the project virtual environment:

```bash
python -m pytest -q
```

Browser tests in `tests/browser/` cover live assignment controls, modality
watermarks, schedule editing, workload views, clipboard behaviour and name
escaping. Install Playwright and its Chromium browser to run these tests.
Pytest skips them when the Playwright package is absent.

```bash
python -m pytest -q tests/browser
```

The browser tests use an isolated page with intercepted requests and require no
running application or live data.

---

## Security

- **Local configuration**: Copy tracked `config.demo.yaml` to ignored `config.yaml`; never commit live credentials
- **Access control**: Enable access and admin protection for networked evaluation; rotate all three demo passwords and generate a unique session secret. Keep Sysadmin credentials private.
- **Shared password sessions**: Operational, admin and Sysadmin access are not individual user identities. Native OIDC/AD integration is not implemented.
- **Network**: Do not expose the debug server or raw Gunicorn listener to the Internet. Use isolated synthetic data and a restricted HTTPS gateway for a hosted demonstration.
- **Privacy**: [Processing documentation template](static/verfahrensverzeichniss.txt) for the operator; it does not certify GDPR compliance.

---

## Licensing

RadIMO Cortex is proprietary software provided by **Dr. Maximilian Russe**.
Public repository visibility does not grant an open-source license.
Free internal evaluation and time-limited, independently operated on-premises pilots are permitted within the EULA after documented acceptance. For evaluation under section 3.1, acceptance may be documented internally without notification to the licensor. Permanent production use requires a separate licence agreement. The EULA governs the details.

- [Proprietary license notice](LICENSE)
- [End User License Agreement (EULA)](static/EULA.txt)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

On-premises deployment may use a physical server, virtual machine or
container. Hosted services, if offered, require separate service terms; no live SaaS offering or public demo endpoint is announced here.
The operator of a specific installation is responsible for providing
applicable operator/contact and privacy information separately.

---

**Made for radiology teams**

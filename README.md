# UniFlow

**AI-powered Personal Schedule Management System**  
*(Hệ thống quản lý và tối ưu lịch trình học tập cá nhân ứng dụng Trí tuệ nhân tạo)*

UniFlow helps university students capture academic announcements from multiple sources, organize them into structured tasks/deadlines/events, detect conflicts, and adapt personal schedules with human-in-the-loop confirmation.

This repository currently implements **Step 1: Project Initialization and Technical Foundation** (minimal end-to-end skeleton: Browser → Next.js → FastAPI → PostgreSQL → FastAPI → Next.js → Browser).

---

## 1. Architecture Overview

UniFlow uses a **Modular Monolith** architecture:

- **Frontend:** One Next.js + TypeScript web application (`frontend/`)
- **Backend:** One FastAPI application (`backend/`) with separated domain modules (`capture`, `organize`, `adapt`, `ai`)
- **Database:** One PostgreSQL database for relational data

```text
Browser <-> Next.js (frontend) <-> FastAPI (backend) <-> PostgreSQL
```

## 2. Tech Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Frontend | Next.js + TypeScript | Web UI and App Router |
| Styling | Tailwind CSS | Consistent UI styling |
| Backend | Python 3.13 + FastAPI | REST API and module orchestration |
| Database | PostgreSQL | Relational storage |
| ORM | SQLAlchemy | Database access layer |
| Migrations | Alembic | Schema versioning |
| Validation | Pydantic / pydantic-settings | Request/response validation & config |
| Testing | Pytest + httpx | Backend API testing |
| Version Control | Git + GitHub | Source control |

## 3. Repository Structure

```text
.
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── lib/
│   │   └── types/
│   ├── .env.local.example
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes/
│   │   │       └── health.py
│   │   ├── core/
│   │   │   └── config.py
│   │   ├── db/
│   │   │   ├── base.py
│   │   │   ├── check.py
│   │   │   └── session.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── repositories/
│   │   ├── services/
│   │   ├── modules/
│   │   │   ├── capture/
│   │   │   ├── organize/
│   │   │   ├── adapt/
│   │   │   └── ai/
│   │   │       ├── ocr/
│   │   │       ├── classification/
│   │   │       ├── embeddings/
│   │   │       └── prediction/
│   │   └── main.py
│   ├── alembic/
│   ├── tests/
│   │   └── test_health.py
│   ├── .env.example
│   └── requirements.txt
├── docs/
│   ├── INITIALIZE_PROJECT.md
│   ├── OVERVIEW.md
│   ├── PROJECT_PROPOSAL.pdf
│   └── RESEARCH_PROMPT.md
├── scripts/
├── docker-compose.yml
├── .gitignore
└── README.md
```

## 4. Prerequisites

- **Git**
- **Node.js** (LTS) and **npm**
- **Python 3.13** (or 3.12 — use consistently across the team)
- **PostgreSQL** (installed locally **or** via Docker Compose)

## 5. Database Setup (PostgreSQL)

Choose **one** option below:

### Option A: Local PostgreSQL (SQL)

Connect with an admin account (e.g., `psql` or pgAdmin) and run:

```sql
CREATE USER uniflow_user WITH PASSWORD 'CHANGE_THIS_PASSWORD';
CREATE DATABASE uniflow_db OWNER uniflow_user;
```

### Option B: Docker Compose

```bash
docker compose up -d
```

This starts PostgreSQL 16 on `localhost:5432` with database `uniflow_db` and user `uniflow_user` (default password: `uniflow_local_password` — override via environment variables if needed).

## 6. Backend Setup & Run

Open **Terminal 1**:

```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend/.env with your real DATABASE_URL password
uvicorn app.main:app --reload
```

On macOS/Linux:

```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit backend/.env with your real DATABASE_URL password
uvicorn app.main:app --reload
```

## 7. Frontend Setup & Run

Open **Terminal 2**:

```powershell
cd frontend
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

On macOS/Linux:

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```

## 8. Verification URLs

| Component | URL | Expected |
| --- | --- | --- |
| Frontend | http://localhost:3000 | UniFlow status page showing live backend/DB status |
| Backend Health | http://localhost:8000/health | `{"status":"ok","service":"uniflow-api"}` |
| Database Health | http://localhost:8000/health/db | `{"status":"ok","database":"connected"}` (or HTTP `503` if unreachable) |
| Swagger UI | http://localhost:8000/docs | Interactive OpenAPI documentation |

## 9. Running Tests & Checks

**Backend tests (Pytest):**

```bash
cd backend
pytest
```

**Frontend lint & production build:**

```bash
cd frontend
npm run lint
npm run build
```

## 10. Secrets & Environment Safety

- Never commit `.env`, `.env.local`, API keys, database passwords, or access tokens.
- Only commit `.env.example` / `.env.local.example` templates with placeholder values.
- Variables prefixed with `NEXT_PUBLIC_` are exposed to the browser bundle — only store public URLs there.

## 11. Current Status & Next Steps

**Completed (Step 1):**
- Unified Git repository and `.gitignore`
- Next.js + TypeScript + Tailwind CSS frontend skeleton
- FastAPI Modular Monolith backend skeleton with `/health` and `/health/db`
- PostgreSQL Docker Compose configuration and environment templates
- Frontend → Backend live health integration with graceful error handling
- Automated backend tests (`pytest`)

**Next (Step 2):**
- Analyze and design core domain models (`User`, `Course`, `Task`, `Event`, `Notification`, `ScheduleProposal`, preferences, and capture metadata)
- Configure Alembic migrations and core CRUD APIs
- Implement the `Capture → Organize → Adapt` pipeline incrementally

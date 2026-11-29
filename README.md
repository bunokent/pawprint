# PawPrint

<p align="center">
  <strong>Help lost pets find their way home.</strong><br>
  A public place to share lost-pet alerts, found-pet posts, and adoption flyers.
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-7-646CFF?style=for-the-badge&logo=vite&logoColor=white">
  <img alt="Django" src="https://img.shields.io/badge/Django-5.2-092E20?style=for-the-badge&logo=django&logoColor=white">
  <img alt="Python" src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white">
</p>
<p align="center">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white">
  <img alt="Redis" src="https://img.shields.io/badge/Redis-7-DC382D?style=for-the-badge&logo=redis&logoColor=white">
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white">
  <img alt="Leaflet" src="https://img.shields.io/badge/Leaflet-1.9-199900?style=for-the-badge&logo=leaflet&logoColor=white">
</p>

PawPrint brings lost-pet alerts, found-pet reports, and adoption outreach into one simple
workflow. Anyone can browse flyers, search for a pet, open the public map, or scan a flyer’s QR
code. Registered users can publish and manage their own posts.

## Three ways to help

| Flyer | What it shares |
| --- | --- |
| **Lost** | A high-contrast emergency alert with last-seen details, contact information, and a QR code. |
| **Found** | A clear post with where and when the pet was found, a photo, and a way to get in touch. |
| **Adoption** | A welcoming profile that helps adoptable pets find a home. |

Each pet has one photo. Uploads pass an animal-photo gate before private storage, and species,
breed, and color suggestions help people complete a flyer. Location details also appear on the
public pet map.

## Start locally (no Docker)

PawPrint runs directly on your machine — no containers. You need **Python 3.12+**, **Node.js
24+**, **uv**, a local **PostgreSQL**, **Redis**, and **Mailpit** (for dev email). Pick your OS:

- [Linux](#on-linux) (Arch/Omarchy or any distro)
- [Windows](#on-windows) (PowerShell + winget)

Both then continue with the same [app setup](#app-setup) below.

### On Linux

```bash
# Arch/Omarchy (use your distro's equivalents elsewhere)
sudo pacman -S postgresql mailpit valkey nodejs npm uv   # valkey ships redis-server
initdb -D ~/pg5433 -U postgres --auth=trust              # dedicated cluster on :5433
pg_ctl -D ~/pg5433 -l ~/pg5433.log -o "-p 5433 -k $HOME/pg5433 -c listen_addresses=127.0.0.1" start
createdb -h 127.0.0.1 -p 5433 -U postgres pawprint
redis-server --port 6379 --bind 127.0.0.1 --daemonize yes
mailpit &                                                # SMTP :1025, web UI http://localhost:8025
```

Keep `POSTGRES_PORT=5433` in `backend/.env` for this dedicated cluster.

### On Windows

Open **PowerShell** (or Windows Terminal) and install the tools with winget:

```powershell
winget install Git.Git Python.Python.3.12 NodeJS.NodeJS.LTS PostgreSQL.PostgreSQL.16
winget install astral-sh.uv                               # or: irm https://astral.sh/uv/install.ps1 | iex
winget install Memurai.MemuraiDeveloper                   # Redis-compatible server on 127.0.0.1:6379
# Mailpit has no winget package: download mailpit-windows-amd64.zip from
# https://github.com/axllent/mailpit/releases and run mailpit.exe (SMTP :1025, UI :8025)
```

Notes for Windows:

- The PostgreSQL installer listens on **127.0.0.1:5432** — set `POSTGRES_PORT=5432` in
  `backend/.env`. Create the database with pgAdmin or `psql -c "CREATE DATABASE pawprint;"`.
- Redis: Memurai (above) runs as a Windows service on 6379; alternatively use WSL2 and
  `redis-server` there. `REDIS_URL=redis://127.0.0.1:6379/0` works either way.
- Run `sh backend/scripts/download_weights.sh` from **Git Bash** (installed with Git) —
  `.gitattributes` pins `*.sh` to LF so the script is safe on Windows.
- WeasyPrint (A4 **PDF** flyer export) needs the Pango/GTK system libraries, which are not
  bundled on Windows — install the GTK3 runtime, or run the backend in WSL2. The A4 **PNG**
  export (Playwright/Chromium) works without it.
- In `backend/`, use `.venv\Scripts\python.exe` (and `.venv\Scripts\celery.exe`) instead of
  `.venv/bin/...`.

### App setup

```bash
git clone https://github.com/bunokent/pawprint.git
cd pawprint
cp backend/.env.example backend/.env                  # Windows: Copy-Item backend/.env.example backend/.env
cp frontend/.env.example frontend/.env                # optional — defaults to http://127.0.0.1:8000
sh backend/scripts/download_weights.sh                # YOLO-World + CLIP weights (direct download, no HF token)
```

Start the three processes (each in its own terminal):

```bash
cd backend
uv sync --extra dev             # resolves the dependencies, writes a LOCAL backend/uv.lock
                                # (git-ignored on purpose — a committed lockfile would conflict
                                # whenever another PR adds a dependency; just run `uv lock` in
                                # backend/ after changing pyproject.toml) and installs into .venv
.venv/bin/python -m playwright install chromium                  # A4 PNG flyer export
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 8000                        # API
.venv/bin/celery -A config worker -Q flyers,images,default -l info

cd frontend
npm install
npm run dev                                                  # Vite dev server
```

On Windows use `.venv\Scripts\python.exe -m playwright install chromium`, `.venv\Scripts\python.exe manage.py ...`
and `.venv\Scripts\celery.exe -A config worker ...` in the same steps.

Open the app at **http://localhost:5173**. The API is at **http://localhost:8000**, with its
interactive schema at **http://localhost:8000/api/docs**. Vite proxies `/api`, `/media`,
`/private-media`, and `/ws` to the API (override with `PAWPRINT_API_URL` in `frontend/.env`).
The backend reads `backend/.env` automatically via python-dotenv; real environment variables
always win.

Environment lives in exactly two files: **`backend/.env`** for the API/worker and
**`frontend/.env`** for the Vite proxy. Google sign-in needs OAuth credentials in
`backend/.env`; email registration works without them. See
[`backend/.env.example`](backend/.env.example) and
[`frontend/.env.example`](frontend/.env.example) for all available settings, and
[the full documentation](docs/DOCUMENTATION.md).

## How it fits together

```mermaid
flowchart LR
    People[People] --> Web[React and TypeScript]
    Web --> API[Django REST API]
    API --> DB[(PostgreSQL)]
    API --> Queue[Redis]
    Queue --> Worker[Celery worker]
    API --> Private[Signed private media]
    Worker --> Private
    Worker --> Export[A4 PDF and PNG flyers]
```

Photos and flyer exports stay outside the public web root. The app serves them through
short-lived signed URLs. Celery handles background image and flyer work, while Leaflet and
OpenStreetMap-based services power location search and the public map.

## Technology

| Area | Tools |
| --- | --- |
| Web app | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Axios |
| API | Python 3.12, Django 5.2, Django REST Framework, drf-spectacular |
| Data and jobs | PostgreSQL 16, Redis 7, Celery, Django Channels |
| Pet photos | YOLO-World, CLIP, Pillow, private local storage |
| Maps and exports | Leaflet, Nominatim, WeasyPrint, Playwright, QR codes |
| Local development | uv (local, git-ignored `uv.lock` — see App setup), npm, GitHub Actions (Linux, Windows, macOS) |

Frontend API types are generated from the backend OpenAPI schema.

## Project map

```text
backend/                 Django API, domain apps, vision services, .env / .env.example, flyer templates
frontend/                React application and Vite configuration
docs/DOCUMENTATION.md    Product, architecture, and operating guide
```

## Development checks

```bash
cd backend
.venv/bin/ruff check .
.venv/bin/mypy apps

cd ../frontend
npm run lint
npm run build
```

GitHub Actions runs the backend lint checks and frontend type-check/build on pushes and pull
requests.

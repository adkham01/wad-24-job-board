# Job Board and Recruitment Tracker

The WAD 2026 individual course project: a web app where candidates find jobs
and track applications, while recruiters publish openings and manage
applicants. Built with Angular, Node.js, Express 5, TypeScript, and SQLite.

The detailed [development plan](docs/job-board.md) describes the scope,
architecture, and implementation steps.

## Install

Requirements:

- Node.js 22 or later and npm.
- [Docker Engine](https://docs.docker.com/engine/) with the Compose plugin for
  the container workflow.
- Optional: [just](https://github.com/casey/just) for the shortcuts below.
  Each recipe is a thin wrapper, so the plain `npm` and `docker compose`
  commands work too.

## Quick start

### Run in a container

```sh
just up        # or: docker compose up --build --detach
```

Open [http://localhost:3000](http://localhost:3000). The container serves the
Angular app and the API from one port and stores SQLite data in the
`sqlite-data` volume, which survives `just down` and image rebuilds. Set
`APP_PORT` to publish a different host port, e.g. `APP_PORT=8080 just up`.

### Develop locally

Install dependencies once:

```sh
just install   # or: (cd backend && npm ci) && (cd frontend && npm ci)
```

In one terminal, start the API; in another, start Angular:

```sh
just dev-backend    # cd backend && npm run dev
just dev-frontend   # cd frontend && npm start
```

Open [http://localhost:4200](http://localhost:4200). The Angular dev server
proxies `/api` requests to the backend at `http://localhost:3000`; the starter
page checks `GET /api/health`.

## Commands

| Command | What it does |
| --- | --- |
| `just check` | Lint, type-check, test, and build both projects |
| `just lint` | Run ESLint in both projects |
| `just test` | Run backend and frontend tests once |
| `just up` | Build the image and start the app in the background |
| `just ps` | Show the container and its health check status |
| `just logs` | Follow the app logs |
| `just down` | Stop the app; SQLite data is kept |
| `just reset-data` | Stop the app and **delete** the SQLite volume |
| `just clean` | Remove build output and local SQLite data; keeps `node_modules` |

Per-project scripts:

| Backend (`cd backend`) | Frontend (`cd frontend`) | What it does |
| --- | --- | --- |
| `npm run dev` | `npm start` | Start with file watching |
| `npm run lint` | `npm run lint` | ESLint (Angular templates included) |
| `npm run typecheck` | — | TypeScript checks without emitting |
| `npm test` | `npm run test:ci` | Run tests once |
| `npm run build` | `npm run build` | Production build |
| `npm run check` | `npm run check` | All of the above |

## Configuration

The backend reads these environment variables. `backend/.env.example`
documents them; copy it to `backend/.env` for `npm run dev`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Address the server listens on |
| `PORT` | `3000` | Port the server listens on |
| `DB_PATH` | `backend/data/job-board.sqlite`; `/data/job-board.sqlite` in the image | SQLite database file; its directory is created at startup |
| `PUBLIC_DIR` | `backend/public` | Compiled Angular app to serve; skipped if it has no `index.html` |

In production Express serves the Angular build, sends `index.html` for
client-side routes, and returns JSON `404` responses for unknown `/api` routes.

## When something goes wrong

| You see | It means |
| --- | --- |
| `npm: command not found` | Install Node.js 22 or later, which includes npm |
| Angular reports a failed `/api/health` request | Start the backend on port `3000`; the dev server forwards `/api` there |
| `EADDRINUSE` or `port is already allocated` | Another process is using port `3000` or `4200`; stop it or set `APP_PORT` |
| `docker-credential-desktop: executable file not found` | `~/.docker/config.json` names a credential helper that is not installed; remove its `credsStore` entry |
| Docker cannot find a source directory | Run Docker commands from the repository root |

## Develop

| Path | What |
| --- | --- |
| `backend/src/` | Express API, configuration, and server entry point |
| `backend/test/` | Backend tests (Node test runner, against `dist/`) |
| `frontend/src/` | Angular application |
| `docs/job-board.md` | Detailed scope and development plan |
| `Dockerfile` | Multi-stage production image with a health check |
| `compose.yaml` | Local container runtime and persistent SQLite volume |
| `Justfile` | Shortcuts for checks and the container workflow |

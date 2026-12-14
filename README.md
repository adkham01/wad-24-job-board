# Job Board and Recruitment Tracker

The WAD 2026 individual course project: a web app where candidates find jobs
and track applications, while recruiters publish openings and manage
applicants. Built with Angular, Node.js, Express 5, TypeScript, and SQLite.

The detailed [development plan](docs/job-board.md) describes the scope,
architecture, and implementation steps.

## Install

Requirements:

- Node.js 22.22.3 or later (24.15 or later on Node 24) and npm, as Angular 22
  requires. Not needed if you only run the container.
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
proxies `/api` requests to the backend at `http://localhost:3000`.

## Demo data

On an empty database, one command creates the schema and demo accounts for every
role, with categories, skills, jobs, applications, and notes:

```sh
# Container
docker compose exec app node dist/cli/init-db.js

# Local development
cd backend && npm run build && npm run init-db
```

It prints the accounts. All share the password `demo-password` unless
`DEMO_PASSWORD` is set, so do not load it where other people can reach the app.
To start again, use `just reset-data` (container) or `just clean` (local).

## Using the app

Anyone can search open jobs by keyword, category, location, salary, workplace,
and type, then sort and page the results; the search is kept in the URL.

- **Candidates** choose their skills under their profile, apply with a cover
  letter until a job's deadline, follow each application's stage, and may
  withdraw it.
- **Recruiters** create jobs with a category, deadline, and required skills, and
  publish and close them. For each job they see applicants with their skill
  match, move them through the stages, and keep internal notes. Every change is
  logged.
- **Administrators** manage accounts, roles, categories, and skills, and can
  manage any job.

## Documentation

- [API reference](docs/api.md)
- [Permission matrix](docs/permissions.md)
- [Database diagram](docs/erd.md)

## Administrator

Registration cannot create an administrator. Create the first one with:

```sh
# Container
docker compose exec -e ADMIN_EMAIL=admin@example.com -e ADMIN_PASSWORD='choose-one' app node dist/cli/create-admin.js

# Local development
cd backend && npm run build && ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='choose-one' npm run create-admin
```

Administrators manage accounts, categories, and skills. Accounts that own jobs
or have applications are disabled rather than deleted. Everyone signed in can
change their name, password, and skills under their profile.

## Commands

On a fresh clone, run `just install` before the lint, test, and check commands.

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
| `COOKIE_SECURE` | `false` | Set to `true` when the app is served over HTTPS |

## Kubernetes

The manifests in `k8s/` run the image with persistent storage. The
[Kubernetes guide](docs/kubernetes.md) covers deployment, verification,
backups, updates, and rollback.

## API

The REST API is served under `/api`. Its endpoints, parameters, and example
responses are in the [API reference](docs/api.md).

## Database

The backend uses SQLite through Node's built-in
[`node:sqlite`](https://nodejs.org/api/sqlite.html) module, so it needs no
native package. On start, the server creates the database file and its
directory if needed, then applies any pending migrations before it accepts
requests. `GET /api/health` returns `503` if the database stops answering.

- The schema lives in `backend/src/db/migrations.ts`. Each migration has a
  version number, which SQLite stores in `PRAGMA user_version`.
- To change the schema, append a migration with the next version. Do not edit
  a migration that has already run against a database. The server refuses to
  start against a database whose version is newer than it knows.
- Foreign keys are enforced, and file databases use WAL journaling.

The tables and their relationships are in the
[database diagram](docs/erd.md). Accounts that own jobs, sent applications, or
wrote notes are disabled rather than deleted, and a job with applications can
only be closed.

To inspect the local database, open `backend/data/job-board.sqlite` with any
SQLite client, for example `sqlite3`.

In production Express serves the Angular build, sends `index.html` for
client-side routes, and returns JSON `404` responses for unknown `/api` routes.

## When something goes wrong

| You see | It means |
| --- | --- |
| `npm: command not found` | Install Node.js 22 or later, which includes npm |
| Angular reports a failed `/api/health` request | Start the backend on port `3000`; the dev server forwards `/api` there |
| `ExperimentalWarning: SQLite is an experimental feature` | Expected on Node.js 22, where `node:sqlite` is marked experimental; the app works normally |
| `Database schema version N is newer than this application supports` | The database was created by a newer version of the app; use that version or point `DB_PATH` at another file |
| `EADDRINUSE` or `port is already allocated` | Another process is using port `3000` or `4200`; stop it or set `APP_PORT` |
| `docker-credential-desktop: executable file not found` | `~/.docker/config.json` names a credential helper that is not installed; remove its `credsStore` entry |
| Docker cannot find a source directory | Run Docker commands from the repository root |

## Develop

| Path | What |
| --- | --- |
| `backend/src/` | Express API, configuration, and server entry point |
| `backend/src/api/` | API routes and input validation |
| `backend/src/services/` | Business rules |
| `backend/src/cli/` | Command-line tools |
| `backend/src/db/` | SQLite connection, migrations, and typed data access |
| `backend/test/` | Backend tests (Node test runner, against `dist/`) |
| `frontend/src/` | Angular application |
| `docs/job-board.md` | Detailed scope and development plan |
| `docs/kubernetes.md` | Kubernetes deployment guide |
| `k8s/` | Kubernetes manifests |
| `Dockerfile` | Multi-stage production image with a health check |
| `compose.yaml` | Local container runtime and persistent SQLite volume |
| `Justfile` | Shortcuts for checks and the container workflow |

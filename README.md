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

## Using the app

Anyone can search and filter published jobs on the home page; the filters are
kept in the URL, so a search can be bookmarked or shared. Recruiters create,
edit, publish, close, reopen, and delete draft postings under **My postings**.
Candidates apply with a cover letter on a job's page and follow each
application's status under **My applications**. Recruiters open **Applications**
on a posting to review candidates and move them through the permitted statuses.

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

Requests and responses are JSON. Errors have the form `{ "error": "message" }`.

Registering or signing in sets a `session` cookie (`HttpOnly`,
`SameSite=Strict`) that lasts 7 days. Passwords are stored as Argon2id hashes
and sessions as hashes of their tokens. Anyone can register as a candidate or a
recruiter. Sign-in attempts are not rate limited.

| Method and path | Who | Does |
| --- | --- | --- |
| `GET /api/health` | Anyone | Returns `{ "status": "ok" }`, or `503` if the database does not answer |
| `POST /api/auth/register` | Anyone | Creates an account from `email`, `password` (8 to 128 characters), `name`, and `role`, and signs in |
| `POST /api/auth/login` | Anyone | Signs in with `email` and `password` |
| `POST /api/auth/logout` | Anyone | Ends the session |
| `GET /api/auth/me` | Signed in | Shows the account |
| `PATCH /api/auth/me` | Signed in | Changes the `name` |
| `GET /api/jobs` | Anyone | Lists published jobs; filters `search`, `location`, `workplace`, `employmentType` |
| `GET /api/jobs/:id` | Anyone | Shows a published job; the owner also sees drafts and closed jobs |
| `GET /api/recruiter/jobs` | Recruiter | Lists own jobs; same filters plus `status` |
| `POST /api/jobs` | Recruiter | Creates a draft or published job |
| `PATCH /api/jobs/:id` | Owner | Edits, publishes, closes, or reopens a job |
| `DELETE /api/jobs/:id` | Owner | Deletes a draft |
| `POST /api/jobs/:id/applications` | Candidate | Applies with a `coverLetter`, once per job |
| `GET /api/applications` | Candidate | Lists own applications |
| `GET /api/jobs/:id/applications` | Owner | Lists a job's applications |
| `PATCH /api/applications/:id` | Owner | Changes an application's `status` |

A job has `title`, `company`, and `location` (up to 150 characters each),
`description` (up to 10,000), `workplace` (`on_site`, `hybrid`, `remote`),
`employmentType` (`full_time`, `part_time`, `contract`, `internship`), and
optional whole-number `salaryMin` and `salaryMax` per year. All but the salary
fields are required on creation. `status` is `draft` (the default),
`published`, or `closed`: a draft can be published, a published job closed, and
a closed job reopened. A `coverLetter` is up to 5,000 characters. Application
statuses move from `submitted` to `in_review`, `interview`, then `accepted`;
any of the first three can move to `rejected`. Unknown fields are refused.

Successful requests return `200`, `201` when something is created, or `204`
for sign-out and deletion.

| Error | Means |
| --- | --- |
| `400` | Invalid input |
| `401` | Sign in required, or wrong email or password |
| `403` | The account has the wrong role |
| `404` | Not found, or owned by another recruiter |
| `409` | Duplicate account or application, or a change the current status does not allow |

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

| Table | Holds |
| --- | --- |
| `users` | Candidates and recruiters; emails are unique, ignoring case |
| `jobs` | Postings owned by a recruiter: `draft`, `published`, or `closed` |
| `sessions` | Signed-in sessions and when they expire |
| `applications` | One per candidate and job: `submitted`, `in_review`, `interview`, `rejected`, or `accepted` |

Deleting a user deletes their jobs and applications; deleting a job deletes
its applications. The typed data access functions are in `users.ts`, `jobs.ts`,
and `applications.ts` next to the migrations. Tests use in-memory databases.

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
| `backend/src/api/` | API routes, validation, and status rules |
| `backend/src/db/` | SQLite connection, migrations, and typed data access |
| `backend/test/` | Backend tests (Node test runner, against `dist/`) |
| `frontend/src/` | Angular application |
| `docs/job-board.md` | Detailed scope and development plan |
| `docs/kubernetes.md` | Kubernetes deployment guide |
| `k8s/` | Kubernetes manifests |
| `Dockerfile` | Multi-stage production image with a health check |
| `compose.yaml` | Local container runtime and persistent SQLite volume |
| `Justfile` | Shortcuts for checks and the container workflow |

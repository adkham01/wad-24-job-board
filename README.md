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

## Quick start

Install dependencies once in each project:

```sh
cd backend && npm ci
cd ../frontend && npm ci
```

In one terminal, start the API:

```sh
cd backend
npm run dev
```

In another terminal, start Angular:

```sh
cd frontend
npm start
```

Open [http://localhost:4200](http://localhost:4200). The frontend proxies
`/api` requests to the backend at `http://localhost:3000`; the starter page
checks `GET /api/health`.

## Commands

| Command | What it does |
| --- | --- |
| `cd backend && npm run dev` | Start the Express API with file watching |
| `cd backend && npm test` | Build the backend and run its tests |
| `cd frontend && npm start` | Start Angular with the API development proxy |
| `cd frontend && npm test -- --watch=false` | Run Angular unit tests once |
| `cd frontend && npm run build` | Create the production Angular build |
| `docker compose up --build` | Build and start the container workflow |
| `docker compose down` | Stop and remove the app container |

The Docker image and Compose workflow are being aligned with these scaffolds;
the full container flow will be completed in the next development step.

## When something goes wrong

| You see | It means |
| --- | --- |
| `npm: command not found` | Install Node.js 22 or later, which includes npm |
| Angular reports a failed `/api/health` request | Start the backend on port `3000`; the dev server forwards `/api` there |
| `EADDRINUSE` | Another process is using port `3000` or `4200`; stop it or choose another port |
| Docker cannot find a source directory | Run Docker commands from the repository root |

## Develop

| Path | What |
| --- | --- |
| `backend/src/` | Express API and server entry point |
| `frontend/src/` | Angular application |
| `docs/job-board.md` | Detailed scope and development plan |
| `Dockerfile` | Multi-stage production container build |
| `compose.yaml` | Local container runtime and persistent SQLite volume |
| `Justfile` | Shortcuts for the container workflow |

The backend reads `HOST` (default `0.0.0.0`) and `PORT` (default `3000`).
`backend/.env.example` lists these settings. The frontend calls the API through
the relative `/api` path, using `frontend/proxy.conf.json` during development.

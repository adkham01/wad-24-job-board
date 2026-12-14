# Job Board and Recruitment Tracker: development plan

Status: Steps 1 to 9, up to and including release verification, are complete.
Step 10, Kubernetes deployment, is prepared: see the
[Kubernetes guide](kubernetes.md). One replica is deployed on a lab cluster, and
health and data persistence are verified. Update, rollback, and restore are not
yet verified.

Date: 2026-12-02. Last updated: 2026-12-14.

The application is a web job board and recruitment tracker for candidates and
recruiters. Candidates find published jobs, apply, and track their applications.
Recruiters create job postings, review applicants, and update application
statuses.

The planned stack is Angular, Node.js, Express 5 with TypeScript, and SQLite.
The backend will expose a REST API under `/api` and serve the production
Angular application. Docker Compose is the local container workflow; the
production image is intended to run in Kubernetes.

The application will live in `backend/` and `frontend/` at the repository root.
The root `Dockerfile`, `compose.yaml`, and `Justfile` provide the container
workflow.

This plan describes the intended scope, user flows, implementation steps, and
decisions still to make. The step sizes are relative, not time estimates.

The course requirements are broader than this plan's scope. Three more steps in
the [compatibility plan](compatibility-plan.md) close the gap.

## Table of contents

- [1. Scope](#1-scope)
- [2. Where the application sits](#2-where-the-application-sits)
- [3. User flows](#3-user-flows)
- [4. Development plan](#4-development-plan)
- [5. Decisions and open questions](#5-decisions-and-open-questions)
- [6. Later work](#6-later-work)

## 1. Scope

The first release:

- Lets visitors browse and search published job postings.
- Lets candidates create an account, submit applications, and track their
  application statuses.
- Lets recruiters create and manage postings and review applications to their
  own jobs.
- Validates user input and protects role-specific actions.
- Provides a responsive Angular interface and an Express REST API.
- Stores users, jobs, and applications in SQLite.
- Builds into a container image that can run locally and in Kubernetes.

The first release does not include payments, external job-site integrations,
email delivery, resume parsing, or a multi-tenant organization management
system. These can be considered after the core recruitment flow works.

## 2. Where the application sits

- The Angular frontend is a browser application in `frontend/`. It calls the
  backend through the `/api` prefix.
- The Express 5 backend is in `backend/`. It owns validation, authentication,
  authorization, business rules, SQLite access, and API error responses.
- The backend serves the compiled Angular assets in production. In local
  development, frontend and backend may run separately and use a configured API
  URL.
- SQLite is a single-instance database. `DB_PATH` selects the database file;
  the container defaults to `/data/job-board.sqlite`.
- Docker Compose mounts a named volume at `/data`, so replacing the container
  does not replace the database.
- Kubernetes runs the same built image. `/data` must use persistent storage,
  and the initial deployment should use one application replica because SQLite
  is not a shared multi-replica database.
- The Express server listens on `0.0.0.0:$PORT`, defaulting to port `3000`.

The expected production build outputs are:

| Component | Expected output |
| --- | --- |
| Backend | `backend/dist/`, with `build` and `start` package scripts |
| Angular browser build | `frontend/dist/job-board/browser/` |
| Served frontend assets | `backend/public/` in the runtime image |
| SQLite database | `DB_PATH`, default `/data/job-board.sqlite` |

The Angular output path was confirmed by its production build. The Dockerfile
copies `frontend/dist/job-board/browser/` into the backend's runtime `public/`
directory, and Express serves it with an `index.html` fallback for client-side
routes.

Both projects use TypeScript 6.0: typescript-eslint, which the lint setup
relies on, does not yet support TypeScript 7.

### Data layer

The backend uses Node's built-in `node:sqlite` module rather than a native
package, so the image needs no build tools. Node.js 22 marks the module as
experimental and prints a warning at startup.

- Versioned migrations in `backend/src/db/migrations.ts` run at startup, each
  in a transaction, and record the schema version in `PRAGMA user_version`.
- Tables are `users`, `jobs`, and `applications`, declared `STRICT`. `CHECK`
  constraints limit roles and statuses to known values, foreign keys cascade
  deletes, and a candidate can apply to a job only once.
- Typed functions in `backend/src/db/` map rows to camelCase objects. Only the
  sign-in lookup returns the password hash.
- Timestamps are ISO 8601 UTC text with milliseconds.

Ownership checks, status transition rules, and validating that a job's owner
is a recruiter belong to the API layer in step 4.

## 3. User flows

| User | Flow | Main behavior |
| --- | --- | --- |
| Visitor | Find a job | Browse published listings, search/filter, and view a job's details |
| Candidate | Apply and follow progress | Sign in, submit an application, and see its current status |
| Recruiter | Publish an opening | Create, edit, publish, or close a job posting |
| Recruiter | Review applicants | See applications for owned postings and update their status |
| Either role | Manage account | Sign in/out and view or update basic profile information |

Job postings are `draft`, `published`, or `closed`. A draft can be published, a
published job closed. A job with applications cannot be deleted. (Changed by the
[compatibility plan](compatibility-plan.md), as are the application stages below.)

Application stages move from `new` to `screening`, `interview`, `offer`, then
`hired`. Any stage before `hired` can move to `rejected`. `hired` and `rejected`
are final.

## 4. Development plan

The work is in ten steps. Steps 1 and 2 establish the app skeleton and start
workflow; the remaining steps build and release the product.

| Step | Delivers | Done when | Size |
| --- | --- | --- | --- |
| 1. Foundation | Express 5 and TypeScript backend with `/api/health`; Angular frontend with local API configuration | Both apps start locally and the frontend can reach the backend health endpoint | S |
| 2. Developer and container workflow | Build, lint, and test scripts; environment example and ignore rules; Dockerfile, Compose, and Just commands | Compose builds and starts the app with persistent SQLite data, and documented checks run | M |
| 3. Backend data layer | User, job posting, and application schema; initialization/migration strategy; typed data access | Database initializes cleanly and core reads/writes work against a test database | M |
| 4. Backend API | Validated job and application endpoints, including ownership and status rules | API tests cover the candidate and recruiter flows and reject invalid or unauthorized actions | M |
| 5. Authentication and backend tests | Sign-in/session approach, password handling, candidate/recruiter roles, focused API tests | Protected actions reject unauthenticated and wrong-role users; core cases pass | L |
| 6. Frontend foundation | Responsive layout, routes, typed API services, loading/empty/error states, accessible page structure | Main pages are navigable and communicate API responses and failures clearly | M |
| 7. Job discovery and posting management | Candidate search, filters, and job details; recruiter posting creation and management | Candidates can find published jobs and recruiters can manage their own postings | M |
| 8. Application tracking | Candidate application submission/history; recruiter applicant review and status controls | Both sides can follow an application through permitted status changes | M |
| 9. Release verification | Backend/frontend tests, lint, type checks, production builds, setup/API documentation | Required checks pass from a clean checkout and a new developer can build the image | M |
| 10. Kubernetes deployment | Deployment, Service, persistent storage, probes, resources, rollout/rollback guidance | One replica starts with persistent data and its health and update procedures are verified | M |

Dependencies: step 2 requires the project manifests from step 1. Steps 3 and 6
can proceed in parallel after the initial scaffolds. Step 4 depends on step 3;
step 5 depends on the API contracts from step 4. Steps 7 and 8 depend on the
relevant API and frontend foundations. Step 9 follows the core flows; step 10
depends on a working production build.

## 5. Decisions and open questions

| Question | Current proposal | Needed by |
| --- | --- | --- |
| Authentication/session strategy | Decided in step 5: server-side sessions in SQLite with an `HttpOnly`, `SameSite=Strict` cookie; Argon2id password hashes | Done |
| Recruiter account creation | Decided in step 5: anyone can register as a recruiter | Done |
| Application contents | Decided in step 4: a cover letter, plus the name and email on the account. No resume upload in the first release | Done |
| Application status rules | Decided in step 4: see [User flows](#3-user-flows). No withdrawal or status history in the first release | Done |
| Job fields and filtering | Decided in step 3: title, company, location, workplace (`on_site`, `hybrid`, `remote`), employment type (`full_time`, `part_time`, `contract`, `internship`), description, and an optional yearly salary range. Filters: status, recruiter, workplace, employment type, location text, and search across title, company, and description | Done |
| SQLite operations in Kubernetes | Run one replica with a persistent volume; move to a server database before requiring multiple writable replicas | Step 10 |
| API documentation | Decided in step 9: a concise endpoint reference in the [README](../README.md#api); no generated OpenAPI docs | Done |

## 6. Later work

- Email verification and notifications for application status changes.
- Resume/document uploads, including size/type limits and safe storage.
- Saved jobs, candidate profiles, and recruiter/company profiles.
- Pagination and richer search once the size of the job catalogue requires them.
- A server database and multiple application replicas if deployment needs
  concurrent horizontal scaling.
- CI and automated deployment after the manual build and Kubernetes workflow
  is stable.

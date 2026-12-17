# Demo script

Start from an empty database, so the accounts and data match the steps below.
`just reset-data` **deletes** the current container data.

```sh
just reset-data
just up
docker compose exec app node dist/cli/init-db.js
```

Open <http://localhost:3000>. Every demo account uses `demo-password`.

## 1. Guest

1. Search for "developer", filter by category and salary, sort by highest salary.
2. Open a job. Point out the deadline and required skills.

## 2. Candidate: `alex@example.com`

1. Open the profile and change a skill.
2. Apply for Backend Developer with a cover letter.
3. Open own applications: the stages are shown, notes are not.

## 3. Recruiter: `rachel@example.com`

1. Create a draft job, then publish it.
2. Open the applicants for Backend Developer and show the skill match.
3. Move Alex to screening, add a note, and show the history.
4. Try to delete Backend Developer: it has applications, so it can only be closed.

## 4. Administrator: `admin@example.com`

1. Change a user's role, then disable an account.
2. Add a skill, then try to delete one that is in use.

## Where the code is

| Question | Look in |
| --- | --- |
| Routes and input validation | `backend/src/api/` |
| Business rules and status transitions | `backend/src/services/` |
| SQL and migrations | `backend/src/db/` |
| Sessions and role checks | `backend/src/api/session.ts`, `backend/src/api/auth.ts` |
| Route guards and pages | `frontend/src/app/` |

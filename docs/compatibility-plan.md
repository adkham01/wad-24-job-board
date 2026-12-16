# Plan: meet the WAD-24 course requirements

Deadline, including the presentation: **2027-02-21**. Requirements:
[topic card](https://gitlab.com/mariusz.jarocki/wad2026/-/blob/main/projects/WAD-24.md)
and
[common part](https://gitlab.com/mariusz.jarocki/wad2026/-/blob/main/projects/README.md).
Where this plan differs from the [development plan](job-board.md), this one
applies.

## Three steps

A step is finished when its features work in the API and the user interface,
with role checks, input validation, tests, and a passing `just check`.

### 1. Administrator, profiles, categories, and skills (done)

- Separate routes, business rules, and data access.
- Make the migration runner safe for rebuilding tables: foreign keys off during
  a migration, so existing jobs and applications are not deleted.
- Administrator role: manage users and roles, categories, and skills.
- Change password; candidates choose skills in their profile.
- A category or skill in use cannot be deleted. The category check arrives with
  job categories in step 2.

### 2. Jobs, applications, and search (done)

- Jobs get a category, deadline, and required skills. Only published jobs within
  their deadline are visible and open.
- A job with applications can only be closed. Administrators manage any job.
- Stages `new → screening → interview → offer → hired`, or `rejected`.
- Withdraw an application, internal notes, and skill match percentage.
- Audit log of stage changes and notes (extended requirement C3).
- Search with category, location, and salary filters, sorting, and pagination
  (extended requirement C1).

### 3. Demo data, documents, and final check (done, except the rehearsal)

- One initialization script: 2 administrators, 5 recruiters with 2 or 3 jobs
  each, 20 candidates, 4 categories, 10 skills, 13 jobs (3 internships, every
  status, one past its deadline), and 31 applications with notes.
- ERD, permission matrix, and API reference with example responses.
- Check every requirement from a fresh clone, then rehearse the presentation.

## Proposed decisions

- Roles are Administrator, Recruiter, and Candidate. The common part also names
  a "User" role: confirm with the lecturer that Candidate counts.
- Administrators are not created through public registration.
- Accounts with jobs or applications are disabled, not deleted.
- Closed jobs cannot be reopened.
- A withdrawn application keeps its history; the candidate cannot reapply.
- `hired` and `rejected` are final.

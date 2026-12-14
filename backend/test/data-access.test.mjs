import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import {
  createApplication,
  findApplicationById,
  listApplicationsByCandidate,
  listApplicationsByJob,
  updateApplicationStage,
} from "../dist/db/applications.js";
import { createEntry } from "../dist/db/catalog.js";
import { IN_MEMORY, initDatabase } from "../dist/db/database.js";
import { createJob, deleteJob, findJobById, listJobs, updateJob } from "../dist/db/jobs.js";
import { containsPattern, isUniqueViolation } from "../dist/db/sql.js";
import { createUser, findUserById, findUserCredentials } from "../dist/db/users.js";

let db;

beforeEach(() => {
  db = initDatabase(IN_MEMORY);
  createEntry(db, "categories", "IT"); // gets id 1
});

afterEach(() => {
  db.close();
});

function recruiter(email = "rita@example.com") {
  return createUser(db, { email, passwordHash: "hash", name: "Rita Recruiter", role: "recruiter" });
}

function candidate(email = "carl@example.com") {
  return createUser(db, { email, passwordHash: "hash", name: "Carl Candidate", role: "candidate" });
}

function job(recruiterId, fields = {}) {
  return createJob(db, {
    recruiterId,
    categoryId: 1,
    deadline: "2999-01-01",
    title: "Backend Engineer",
    company: "Acme",
    location: "Berlin, Germany",
    workplace: "hybrid",
    employmentType: "full_time",
    description: "Build APIs with Node.js.",
    ...fields,
  });
}

describe("users", () => {
  test("create and find a user without exposing the password hash", () => {
    const user = createUser(db, {
      email: " Ana@Example.com ",
      passwordHash: "secret-hash",
      name: " Ana ",
      role: "candidate",
    });

    assert.equal(user.email, "Ana@Example.com");
    assert.equal(user.name, "Ana");
    assert.match(user.createdAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.ok(!("passwordHash" in user));
    assert.deepEqual(findUserById(db, user.id), user);
    assert.equal(findUserById(db, 999), undefined);
  });

  test("find credentials by email, ignoring case", () => {
    const user = recruiter();

    assert.deepEqual(findUserCredentials(db, "RITA@example.com"), { ...user, passwordHash: "hash" });
    assert.equal(findUserCredentials(db, "nobody@example.com"), undefined);
  });

  test("report a duplicate email as a unique violation", () => {
    recruiter();

    assert.throws(() => recruiter("Rita@Example.com"), (error) => isUniqueViolation(error));
    assert.equal(isUniqueViolation(new Error("other")), false);
  });
});

describe("jobs", () => {
  test("create a draft job by default and find it", () => {
    const owner = recruiter();
    const created = job(owner.id, { salaryMin: 50_000, salaryMax: 70_000 });

    assert.equal(created.status, "draft");
    assert.equal(created.recruiterId, owner.id);
    assert.equal(created.salaryMin, 50_000);
    assert.deepEqual(findJobById(db, created.id), created);
    assert.equal(findJobById(db, 999), undefined);
  });

  test("leave an undisclosed salary as null", () => {
    const created = job(recruiter().id);

    assert.equal(created.salaryMin, null);
    assert.equal(created.salaryMax, null);
  });

  test("filter by status, owner, workplace, employment type, location, and search text", () => {
    const rita = recruiter();
    const otto = recruiter("otto@example.com");
    const backend = job(rita.id, { status: "published" });
    const intern = job(rita.id, {
      title: "Design Intern",
      company: "Pixel Co",
      location: "Remote",
      workplace: "remote",
      employmentType: "internship",
      description: "Sketch interfaces.",
      status: "published",
    });
    const draft = job(otto.id, { title: "Data Engineer" });

    const ids = (filters) => listJobs(db, filters).map((found) => found.id);

    assert.deepEqual(ids(), [draft.id, intern.id, backend.id]);
    assert.deepEqual(ids({ status: "published" }), [intern.id, backend.id]);
    assert.deepEqual(ids({ recruiterId: otto.id }), [draft.id]);
    assert.deepEqual(ids({ workplace: "remote" }), [intern.id]);
    assert.deepEqual(ids({ employmentType: "full_time" }), [draft.id, backend.id]);
    assert.deepEqual(ids({ location: "berlin" }), [draft.id, backend.id]);
    assert.deepEqual(ids({ search: "pixel" }), [intern.id]);
    assert.deepEqual(ids({ search: "node.js" }), [draft.id, backend.id]);
    assert.deepEqual(ids({ search: "engineer", status: "published" }), [backend.id]);
    assert.deepEqual(ids({ search: "  " }), [draft.id, intern.id, backend.id]);
  });

  test("treat % and _ in search text literally", () => {
    const owner = recruiter();
    const percent = job(owner.id, { title: "100% Remote Engineer" });
    job(owner.id, { title: "100 Remote Engineers" });

    assert.equal(containsPattern("50%_a\\b"), "%50\\%\\_a\\\\b%");
    assert.deepEqual(
      listJobs(db, { search: "100%" }).map((found) => found.id),
      [percent.id],
    );
  });

  test("update only the given fields and refresh updatedAt", async () => {
    const created = job(recruiter().id, { salaryMin: 40_000 });
    await new Promise((resolve) => setTimeout(resolve, 5));

    const updated = updateJob(db, created.id, { title: "Senior Backend Engineer", status: "published", salaryMin: null });

    assert.equal(updated.title, "Senior Backend Engineer");
    assert.equal(updated.status, "published");
    assert.equal(updated.salaryMin, null);
    assert.equal(updated.company, created.company);
    assert.ok(updated.updatedAt > created.updatedAt);
    assert.equal(updated.createdAt, created.createdAt);
  });

  test("return undefined when updating a missing job, and the job when nothing changes", () => {
    const created = job(recruiter().id);

    assert.equal(updateJob(db, 999, { title: "Nope" }), undefined);
    assert.deepEqual(updateJob(db, created.id, {}), created);
  });

  test("delete a job together with its applications", () => {
    const created = job(recruiter().id, { status: "published" });
    const application = createApplication(db, { jobId: created.id, candidateId: candidate().id });

    assert.equal(deleteJob(db, created.id), true);
    assert.equal(findJobById(db, created.id), undefined);
    assert.equal(findApplicationById(db, application.id), undefined);
    assert.equal(deleteJob(db, created.id), false);
  });
});

describe("applications", () => {
  test("create a new application and find it", () => {
    const posted = job(recruiter().id, { status: "published" });
    const applicant = candidate();
    const application = createApplication(db, {
      jobId: posted.id,
      candidateId: applicant.id,
      coverLetter: "I would love to join.",
    });

    assert.equal(application.stage, "new");
    assert.equal(application.coverLetter, "I would love to join.");
    assert.deepEqual(findApplicationById(db, application.id), application);
    assert.equal(findApplicationById(db, 999), undefined);
  });

  test("allow one application per candidate and job", () => {
    const posted = job(recruiter().id, { status: "published" });
    const applicant = candidate();
    createApplication(db, { jobId: posted.id, candidateId: applicant.id });

    assert.throws(
      () => createApplication(db, { jobId: posted.id, candidateId: applicant.id }),
      (error) => isUniqueViolation(error),
    );
  });

  test("list a candidate's applications with their jobs, newest first", () => {
    const owner = recruiter();
    const first = job(owner.id, { title: "First", status: "published" });
    const second = job(owner.id, { title: "Second", status: "closed" });
    const applicant = candidate();
    const other = candidate("other@example.com");
    createApplication(db, { jobId: first.id, candidateId: applicant.id });
    createApplication(db, { jobId: second.id, candidateId: applicant.id });
    createApplication(db, { jobId: first.id, candidateId: other.id });

    const listed = listApplicationsByCandidate(db, applicant.id);

    assert.deepEqual(
      listed.map((application) => application.job),
      [
        { title: "Second", company: "Acme", status: "closed", deadline: "2999-01-01" },
        { title: "First", company: "Acme", status: "published", deadline: "2999-01-01" },
      ],
    );
  });

  test("list a job's applications with their candidates, oldest first", () => {
    const posted = job(recruiter().id, { status: "published" });
    const carl = candidate();
    const dana = createUser(db, { email: "dana@example.com", passwordHash: "h", name: "Dana", role: "candidate" });
    createApplication(db, { jobId: posted.id, candidateId: carl.id });
    createApplication(db, { jobId: posted.id, candidateId: dana.id });

    assert.deepEqual(
      listApplicationsByJob(db, posted.id).map((application) => application.candidate),
      [
        { name: "Carl Candidate", email: "carl@example.com" },
        { name: "Dana", email: "dana@example.com" },
      ],
    );
    assert.deepEqual(listApplicationsByJob(db, 999), []);
  });

  test("update an application's stage", () => {
    const posted = job(recruiter().id, { status: "published" });
    const application = createApplication(db, { jobId: posted.id, candidateId: candidate().id });

    const updated = updateApplicationStage(db, application.id, "interview");

    assert.equal(updated.stage, "interview");
    assert.equal(updateApplicationStage(db, 999, "hired"), undefined);
    assert.throws(() => updateApplicationStage(db, application.id, "accepted"), /CHECK constraint failed/);
  });
});

import assert from "node:assert/strict";
import { once } from "node:events";
import { afterEach, beforeEach, describe, test } from "node:test";
import { createApp } from "../dist/app.js";
import { IN_MEMORY, initDatabase } from "../dist/db/database.js";
import { createUser, findUserById } from "../dist/db/users.js";

const posting = {
  title: "Backend developer",
  company: "Acme",
  location: "Tashkent",
  workplace: "hybrid",
  employmentType: "full_time",
  description: "Build APIs.",
};

let db;
let server;
let base;
let recruiter;
let otherRecruiter;
let candidate;
let otherCandidate;

beforeEach(async () => {
  db = initDatabase(IN_MEMORY);
  const user = (name, role) => createUser(db, { email: `${name}@example.com`, passwordHash: "x", name, role });
  recruiter = user("rita", "recruiter");
  otherRecruiter = user("ron", "recruiter");
  candidate = user("cara", "candidate");
  otherCandidate = user("carl", "candidate");

  // Skips sign-in, which auth.test.mjs covers, to test the other rules.
  const authenticate = (request) => findUserById(db, Number(request.get("x-test-user") ?? 0));
  server = createApp({ db, authenticate }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}/api`;
});

afterEach(async () => {
  server.close();
  await once(server, "close");
  db.close();
});

async function call(method, path, { as, body, raw } = {}) {
  const headers = {};
  if (as) headers["x-test-user"] = String(as.id);
  if (body !== undefined || raw !== undefined) headers["content-type"] = "application/json";

  const response = await fetch(base + path, { method, headers, body: raw ?? (body && JSON.stringify(body)) });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}

async function publish(changes = {}) {
  const created = await call("POST", "/jobs", { as: recruiter, body: { ...posting, status: "published", ...changes } });
  assert.equal(created.status, 201);
  return created.body.job;
}

describe("flows", () => {
  test("a recruiter publishes, a candidate applies, and the status advances to accepted", async () => {
    const draft = (await call("POST", "/jobs", { as: recruiter, body: posting })).body.job;
    assert.equal(draft.status, "draft");
    assert.equal(draft.recruiterId, recruiter.id);
    assert.deepEqual((await call("GET", "/jobs")).body.jobs, []);

    await call("PATCH", `/jobs/${draft.id}`, { as: recruiter, body: { status: "published" } });
    assert.equal((await call("GET", "/jobs?search=backend&workplace=hybrid&location=")).body.jobs.length, 1);

    const applied = await call("POST", `/jobs/${draft.id}/applications`, {
      as: candidate,
      body: { coverLetter: "Hello" },
    });
    assert.equal(applied.status, 201);

    const received = await call("GET", `/jobs/${draft.id}/applications`, { as: recruiter });
    assert.equal(received.body.applications[0].candidate.email, candidate.email);

    for (const status of ["in_review", "interview", "accepted"]) {
      const updated = await call("PATCH", `/applications/${applied.body.application.id}`, {
        as: recruiter,
        body: { status },
      });
      assert.equal(updated.status, 200);
    }

    const mine = await call("GET", "/applications", { as: candidate });
    assert.equal(mine.body.applications[0].status, "accepted");
    assert.deepEqual((await call("GET", "/applications", { as: otherCandidate })).body.applications, []);
  });

  test("closed jobs are hidden, refuse applications, and can be reopened", async () => {
    const job = await publish();
    await call("PATCH", `/jobs/${job.id}`, { as: recruiter, body: { status: "closed" } });

    assert.equal((await call("GET", `/jobs/${job.id}`)).status, 404);
    assert.equal((await call("GET", `/jobs/${job.id}`, { as: recruiter })).status, 200);
    assert.equal((await call("GET", "/recruiter/jobs?status=closed", { as: recruiter })).body.jobs.length, 1);
    assert.equal(
      (await call("POST", `/jobs/${job.id}/applications`, { as: candidate, body: { coverLetter: "Hi" } })).status,
      404,
    );
    assert.equal((await call("PATCH", `/jobs/${job.id}`, { as: recruiter, body: { status: "published" } })).status, 200);
  });
});

describe("rejections", () => {
  test("visitors and the wrong role cannot use protected actions", async () => {
    const job = await publish();
    const actions = [
      ["POST", "/jobs", candidate],
      ["PATCH", `/jobs/${job.id}`, candidate],
      ["DELETE", `/jobs/${job.id}`, candidate],
      ["GET", "/recruiter/jobs", candidate],
      ["GET", `/jobs/${job.id}/applications`, candidate],
      ["PATCH", "/applications/1", candidate],
      ["POST", `/jobs/${job.id}/applications`, recruiter],
      ["GET", "/applications", recruiter],
    ];

    for (const [method, path, wrongRole] of actions) {
      assert.equal((await call(method, path)).status, 401, `${method} ${path}`);
      assert.equal((await call(method, path, { as: wrongRole })).status, 403, `${method} ${path}`);
    }
  });

  test("recruiters cannot touch another recruiter's jobs or applications", async () => {
    const job = await publish();
    const { body } = await call("POST", `/jobs/${job.id}/applications`, {
      as: candidate,
      body: { coverLetter: "Hi" },
    });
    const as = otherRecruiter;

    assert.equal((await call("PATCH", `/jobs/${job.id}`, { as, body: { title: "Mine" } })).status, 404);
    assert.equal((await call("DELETE", `/jobs/${job.id}`, { as })).status, 404);
    assert.equal((await call("GET", `/jobs/${job.id}/applications`, { as })).status, 404);
    assert.equal(
      (await call("PATCH", `/applications/${body.application.id}`, { as, body: { status: "rejected" } })).status,
      404,
    );
  });

  test("invalid input is refused", async () => {
    const invalid = [
      {},
      { ...posting, title: "  " },
      { ...posting, workplace: "moon" },
      { ...posting, salaryMin: -1 },
      { ...posting, salaryMin: 2, salaryMax: 1 },
      { ...posting, recruiterId: otherRecruiter.id },
      { ...posting, status: "closed" },
      [posting],
    ];

    for (const body of invalid) {
      assert.equal((await call("POST", "/jobs", { as: recruiter, body })).status, 400, JSON.stringify(body));
    }

    assert.equal((await call("POST", "/jobs", { as: recruiter, raw: "{" })).status, 400);
    assert.equal((await call("GET", "/jobs?status=draft")).status, 400);
    assert.equal((await call("GET", "/jobs?search=a&search=b")).status, 400);
    assert.equal((await call("GET", "/jobs/abc")).status, 404);

    const job = await publish({ salaryMin: 10 });
    assert.equal((await call("PATCH", `/jobs/${job.id}`, { as: recruiter, body: { salaryMax: 5 } })).status, 400);
    assert.equal((await call("POST", `/jobs/${job.id}/applications`, { as: candidate, body: {} })).status, 400);
  });

  test("status rules, duplicates, and deletion of published jobs are conflicts", async () => {
    const job = await publish();
    const apply = () =>
      call("POST", `/jobs/${job.id}/applications`, { as: candidate, body: { coverLetter: "Hi" } });
    const { application } = (await apply()).body;
    const setStatus = (status) =>
      call("PATCH", `/applications/${application.id}`, { as: recruiter, body: { status } });

    assert.equal((await apply()).status, 409);
    assert.equal((await setStatus("accepted")).status, 409);
    assert.equal((await setStatus("rejected")).status, 200);
    assert.equal((await setStatus("in_review")).status, 409);
    assert.equal((await call("PATCH", `/jobs/${job.id}`, { as: recruiter, body: { status: "draft" } })).status, 409);
    assert.equal((await call("DELETE", `/jobs/${job.id}`, { as: recruiter })).status, 409);

    const draft = (await call("POST", "/jobs", { as: recruiter, body: posting })).body.job;
    assert.equal((await call("DELETE", `/jobs/${draft.id}`, { as: recruiter })).status, 204);
  });
});

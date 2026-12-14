import assert from "node:assert/strict";
import { once } from "node:events";
import { afterEach, beforeEach, describe, test } from "node:test";
import { createApp } from "../dist/app.js";
import { IN_MEMORY, initDatabase } from "../dist/db/database.js";
import { createEntry } from "../dist/db/catalog.js";
import { createUser, findUserById } from "../dist/db/users.js";

const posting = {
  title: "Backend developer",
  company: "Acme",
  location: "Tashkent",
  workplace: "hybrid",
  employmentType: "full_time",
  description: "Build APIs.",
  categoryId: 1,
  deadline: "2999-01-01",
};

let db;
let server;
let base;
let recruiter;
let otherRecruiter;
let candidate;
let otherCandidate;
let admin;

beforeEach(async () => {
  db = initDatabase(IN_MEMORY);
  const user = (name, role) => createUser(db, { email: `${name}@example.com`, passwordHash: "x", name, role });
  recruiter = user("rita", "recruiter");
  otherRecruiter = user("ron", "recruiter");
  candidate = user("cara", "candidate");
  otherCandidate = user("carl", "candidate");
  admin = user("ada", "admin");
  createEntry(db, "categories", "IT"); // id 1
  createEntry(db, "skills", "SQL"); // id 1
  createEntry(db, "skills", "Node.js"); // id 2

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
  test("a recruiter publishes, a candidate applies, and the application advances to hired", async () => {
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

    for (const stage of ["screening", "interview", "offer", "hired"]) {
      const updated = await call("PATCH", `/applications/${applied.body.application.id}`, {
        as: recruiter,
        body: { stage },
      });
      assert.equal(updated.status, 200);
    }

    const mine = await call("GET", "/applications", { as: candidate });
    assert.equal(mine.body.applications[0].stage, "hired");
    assert.deepEqual((await call("GET", "/applications", { as: otherCandidate })).body.applications, []);
  });

  test("closed jobs are hidden, refuse applications, and stay closed", async () => {
    const job = await publish();
    await call("PATCH", `/jobs/${job.id}`, { as: recruiter, body: { status: "closed" } });

    assert.equal((await call("GET", `/jobs/${job.id}`)).status, 404);
    assert.equal((await call("GET", `/jobs/${job.id}`, { as: recruiter })).status, 200);
    assert.equal((await call("GET", "/recruiter/jobs?status=closed", { as: recruiter })).body.jobs.length, 1);
    assert.equal(
      (await call("POST", `/jobs/${job.id}/applications`, { as: candidate, body: { coverLetter: "Hi" } })).status,
      404,
    );
    assert.equal((await call("PATCH", `/jobs/${job.id}`, { as: recruiter, body: { status: "published" } })).status, 409);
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
      (await call("PATCH", `/applications/${body.application.id}`, { as, body: { stage: "rejected" } })).status,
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

  test("stage rules, duplicates, and deleting a job with applications are conflicts", async () => {
    const job = await publish();
    const apply = () =>
      call("POST", `/jobs/${job.id}/applications`, { as: candidate, body: { coverLetter: "Hi" } });
    const { application } = (await apply()).body;
    const move = (stage) => call("PATCH", `/applications/${application.id}`, { as: recruiter, body: { stage } });

    assert.equal((await apply()).status, 409);
    assert.equal((await move("hired")).status, 409);
    assert.equal((await move("rejected")).status, 200);
    assert.equal((await move("screening")).status, 409);
    assert.equal((await call("PATCH", `/jobs/${job.id}`, { as: recruiter, body: { status: "draft" } })).status, 409);
    assert.equal((await call("DELETE", `/jobs/${job.id}`, { as: recruiter })).status, 409);

    const unused = await publish();
    assert.equal((await call("DELETE", `/jobs/${unused.id}`, { as: recruiter })).status, 204);
  });
});

describe("deadlines, skills, notes, and withdrawal", () => {
  const applyTo = (job, as = candidate) =>
    call("POST", `/jobs/${job.id}/applications`, { as, body: { coverLetter: "Hi" } });

  test("an expired job is hidden and refuses applications", async () => {
    const job = await publish();
    db.prepare("UPDATE jobs SET deadline = '2000-01-01'").run();

    assert.equal((await call("GET", "/jobs")).body.total, 0);
    assert.equal((await call("GET", `/jobs/${job.id}`, { as: candidate })).status, 404);
    assert.equal((await call("GET", `/jobs/${job.id}`, { as: admin })).status, 200);
    assert.equal((await applyTo(job)).status, 409);

    for (const deadline of ["2000-01-02", "2999-02-30", "soon"]) {
      assert.equal((await call("PATCH", `/jobs/${job.id}`, { as: recruiter, body: { deadline } })).status, 400);
    }
  });

  test("unknown categories and skills are refused, and used ones cannot be deleted", async () => {
    for (const changes of [{ categoryId: 9 }, { skillIds: [9] }, { categoryId: undefined }]) {
      const created = await call("POST", "/jobs", { as: recruiter, body: { ...posting, ...changes } });
      assert.equal(created.status, 400, JSON.stringify(changes));
    }

    await publish({ skillIds: [1] });
    assert.equal((await call("DELETE", "/admin/categories/1", { as: admin })).status, 409);
    assert.equal((await call("DELETE", "/admin/skills/1", { as: admin })).status, 409);
  });

  test("recruiters see the skill match, notes, and history; candidates never do", async () => {
    const job = await publish({ skillIds: [1, 2] });
    await call("PUT", "/auth/me/skills", { as: candidate, body: { skillIds: [1] } });
    const { application } = (await applyTo(job)).body;
    const path = `/applications/${application.id}`;

    const [applicant] = (await call("GET", `/jobs/${job.id}/applications`, { as: recruiter })).body.applications;
    assert.deepEqual(applicant.skillMatch, { matched: 1, required: 2, percent: 50 });

    await call("PATCH", path, { as: recruiter, body: { stage: "screening" } });
    const noted = await call("POST", `${path}/notes`, { as: admin, body: { text: "Strong CV" } });
    assert.equal(noted.status, 201);
    assert.equal(noted.body.notes[0].author, "ada");
    assert.deepEqual(
      noted.body.history.map((event) => [event.action, event.actor, event.toStage]),
      [["applied", "cara", "new"], ["stage_changed", "rita", "screening"], ["note_added", "ada", null]],
    );

    for (const as of [candidate, otherRecruiter]) {
      const expected = as === candidate ? 403 : 404;
      assert.equal((await call("GET", path, { as })).status, expected);
      assert.equal((await call("POST", `${path}/notes`, { as, body: { text: "x" } })).status, expected);
    }
    assert.doesNotMatch(JSON.stringify((await call("GET", "/applications", { as: candidate })).body), /Strong CV/);
  });

  test("a candidate withdraws once, and cannot apply again", async () => {
    const job = await publish();
    const { application } = (await applyTo(job)).body;
    const withdraw = (as) => call("POST", `/applications/${application.id}/withdraw`, { as });

    assert.equal((await withdraw(otherCandidate)).status, 404);
    assert.ok((await withdraw(candidate)).body.application.withdrawnAt);
    assert.equal((await withdraw(candidate)).status, 409);
    assert.equal((await applyTo(job)).status, 409);
    const moved = await call("PATCH", `/applications/${application.id}`, { as: recruiter, body: { stage: "screening" } });
    assert.equal(moved.status, 409);
  });
});

describe("search", () => {
  test("filters by category and salary, sorts, and pages", async () => {
    const low = await publish({ title: "Low", salaryMax: 100, deadline: "2999-03-01" });
    const high = await publish({ title: "High", salaryMin: 500, deadline: "2999-02-01" });
    const unpaid = await publish({ title: "Unpaid" });
    const titles = async (query) => (await call("GET", `/jobs?${query}`)).body.jobs.map((job) => job.title);

    assert.deepEqual(await titles("sort=salary"), [high.title, low.title, unpaid.title]);
    assert.deepEqual(await titles("sort=deadline"), [unpaid.title, high.title, low.title]);
    assert.deepEqual(await titles("salary=200"), ["High"]);
    assert.deepEqual(await titles("category=2"), []);

    const second = (await call("GET", "/jobs?page=2&pageSize=2")).body;
    assert.deepEqual([second.total, second.page, second.jobs.length], [3, 2, 1]);

    for (const query of ["page=0", "pageSize=51", "sort=title", "salary=-1"]) {
      assert.equal((await call("GET", `/jobs?${query}`)).status, 400, query);
    }
  });
});

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { promisify } from "node:util";
import { createApp } from "../dist/app.js";
import { IN_MEMORY, initDatabase } from "../dist/db/database.js";
import { createEntry } from "../dist/db/catalog.js";
import { createJob } from "../dist/db/jobs.js";
import { createAccount } from "../dist/services/accounts.js";

const PASSWORD = "correct horse";

let db;
let server;
let base;
let admin;
let adminUser;

beforeEach(async () => {
  db = initDatabase(IN_MEMORY);
  server = createApp({ db }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}/api`;
  adminUser = await createAccount(db, { email: "ada@example.com", name: "Ada", role: "admin", password: PASSWORD });
  admin = await signIn("ada@example.com");
});

afterEach(async () => {
  server.close();
  await once(server, "close");
  db.close();
});

async function call(method, path, { cookie, body } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body) headers["content-type"] = "application/json";

  const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  const text = await response.text();
  const cookieSet = response.headers.getSetCookie()[0]?.split(";")[0];
  return { status: response.status, body: text ? JSON.parse(text) : undefined, cookie: cookieSet };
}

async function signIn(email, password = PASSWORD) {
  return (await call("POST", "/auth/login", { body: { email, password } })).cookie;
}

async function register(email, role) {
  const created = await call("POST", "/auth/register", { body: { email, role, name: "N", password: PASSWORD } });
  return { cookie: created.cookie, user: created.body.user };
}

describe("account management", () => {
  test("only administrators may manage accounts and dictionaries", async () => {
    const { cookie } = await register("r@example.com", "recruiter");
    const actions = [
      ["GET", "/admin/users"],
      ["POST", "/admin/users"],
      ["PATCH", "/admin/users/1"],
      ["DELETE", "/admin/users/1"],
      ["POST", "/admin/skills"],
      ["PATCH", "/admin/categories/1"],
      ["DELETE", "/admin/skills/1"],
    ];

    for (const [method, path] of actions) {
      assert.equal((await call(method, path)).status, 401, `visitor ${method} ${path}`);
      assert.equal((await call(method, path, { cookie })).status, 403, `recruiter ${method} ${path}`);
    }
  });

  test("disabling an account signs it out and blocks signing in", async () => {
    const { cookie, user } = await register("c@example.com", "candidate");
    const path = `/admin/users/${user.id}`;

    assert.equal((await call("PATCH", path, { cookie: admin, body: { active: false } })).status, 200);
    assert.equal((await call("GET", "/auth/me", { cookie })).status, 401);
    assert.equal(
      (await call("POST", "/auth/login", { body: { email: user.email, password: PASSWORD } })).status,
      403,
    );

    await call("PATCH", path, { cookie: admin, body: { active: true } });
    assert.ok(await signIn(user.email));
  });

  test("administrators cannot lock themselves out", async () => {
    const path = `/admin/users/${adminUser.id}`;

    assert.equal((await call("PATCH", path, { cookie: admin, body: { role: "candidate" } })).status, 409);
    assert.equal((await call("PATCH", path, { cookie: admin, body: { active: false } })).status, 409);
    assert.equal((await call("DELETE", path, { cookie: admin })).status, 409);
  });

  test("an account with jobs is kept and keeps a role that fits them", async () => {
    const { user } = await register("r@example.com", "recruiter");
    createJob(db, {
      recruiterId: user.id,
      categoryId: createEntry(db, "categories", "IT").id,
      deadline: "2999-01-01",
      title: "T",
      company: "C",
      location: "L",
      workplace: "remote",
      employmentType: "contract",
      description: "D",
    });
    const path = `/admin/users/${user.id}`;

    assert.equal((await call("DELETE", path, { cookie: admin })).status, 409);
    assert.equal((await call("PATCH", path, { cookie: admin, body: { role: "candidate" } })).status, 409);
    assert.equal((await call("PATCH", path, { cookie: admin, body: { role: "admin" } })).status, 200);
  });

  test("creates and deletes an unused account", async () => {
    const body = { email: "new@example.com", name: "New", role: "admin", password: PASSWORD };
    const created = await call("POST", "/admin/users", { cookie: admin, body });

    assert.equal(created.status, 201);
    assert.equal(created.body.user.role, "admin");
    assert.equal((await call("GET", "/admin/users", { cookie: admin })).body.users.length, 2);
    assert.equal((await call("DELETE", `/admin/users/${created.body.user.id}`, { cookie: admin })).status, 204);
  });
});

describe("categories, skills, and profile", () => {
  test("names are unique and a chosen skill cannot be deleted", async () => {
    const skill = (await call("POST", "/admin/skills", { cookie: admin, body: { name: "SQL" } })).body.entry;
    assert.equal((await call("POST", "/admin/skills", { cookie: admin, body: { name: "sql" } })).status, 409);
    assert.equal((await call("POST", "/admin/skills", { cookie: admin, body: { name: " " } })).status, 400);
    assert.deepEqual((await call("GET", "/skills")).body.skills, [skill]);

    const { cookie } = await register("c@example.com", "candidate");
    const chosen = await call("PUT", "/auth/me/skills", { cookie, body: { skillIds: [skill.id, skill.id] } });
    assert.deepEqual(chosen.body.skills, [skill]);
    assert.equal((await call("PUT", "/auth/me/skills", { cookie, body: { skillIds: [999] } })).status, 400);
    assert.equal((await call("DELETE", `/admin/skills/${skill.id}`, { cookie: admin })).status, 409);

    await call("PUT", "/auth/me/skills", { cookie, body: { skillIds: [] } });
    assert.equal((await call("DELETE", `/admin/skills/${skill.id}`, { cookie: admin })).status, 204);
  });

  test("renames and deletes a category", async () => {
    const { entry } = (await call("POST", "/admin/categories", { cookie: admin, body: { name: "IT" } })).body;
    const path = `/admin/categories/${entry.id}`;

    assert.equal((await call("PATCH", path, { cookie: admin, body: { name: "Software" } })).status, 200);
    assert.equal((await call("GET", "/categories")).body.categories[0].name, "Software");
    assert.equal((await call("DELETE", path, { cookie: admin })).status, 204);
    assert.equal((await call("DELETE", path, { cookie: admin })).status, 404);
  });

  test("changing the password needs the current one and ends other sessions", async () => {
    const other = await signIn("ada@example.com");
    const change = (currentPassword) =>
      call("PUT", "/auth/me/password", { cookie: admin, body: { currentPassword, newPassword: "battery staple" } });

    assert.equal((await change("wrong horse")).status, 400);
    assert.equal((await change(PASSWORD)).status, 204);
    assert.equal((await call("GET", "/auth/me", { cookie: admin })).status, 200);
    assert.equal((await call("GET", "/auth/me", { cookie: other })).status, 401);
    assert.ok(await signIn("ada@example.com", "battery staple"));
  });
});

describe("demo data", () => {
  test("loads everything the assignment lists, once", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "job-board-demo-"));
    const env = { ...process.env, DB_PATH: path.join(dir, "demo.sqlite") };
    const run = () => promisify(execFile)(process.execPath, ["dist/cli/init-db.js"], { env });

    try {
      await run();
      const demo = initDatabase(env.DB_PATH);
      const count = (sql) => demo.prepare(`SELECT count(*) AS n FROM ${sql}`).get().n;

      assert.equal(count("users WHERE role = 'admin'"), 2);
      assert.equal(count("users WHERE role = 'recruiter'"), 5);
      assert.equal(count("users WHERE role = 'candidate'"), 20);
      // Every recruiter posts two or three jobs, and every candidate applies.
      const perRecruiter = demo.prepare("SELECT count(*) AS n FROM jobs GROUP BY recruiter_id").all();
      assert.equal(perRecruiter.length, 5);
      assert.ok(perRecruiter.every(({ n }) => n === 2 || n === 3));
      assert.equal(count("(SELECT DISTINCT candidate_id FROM applications)"), 20);
      assert.equal(count("jobs WHERE employment_type = 'internship'"), 3);
      assert.ok(count("categories") >= 4);
      assert.ok(count("skills") >= 10);
      assert.ok(count("jobs") >= 6);
      assert.equal(count("(SELECT DISTINCT status FROM jobs)"), 3);
      assert.ok(count("jobs WHERE status = 'published' AND deadline < date('now')") >= 1);
      assert.ok(count("applications") >= 15);
      assert.equal(count("(SELECT DISTINCT stage FROM applications)"), 6);
      assert.ok(count("notes") > 0);
      demo.close();

      await assert.rejects(run(), /already has accounts/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

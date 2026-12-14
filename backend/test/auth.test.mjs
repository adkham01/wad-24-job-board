import assert from "node:assert/strict";
import { once } from "node:events";
import { afterEach, beforeEach, describe, test } from "node:test";
import { createApp } from "../dist/app.js";
import { IN_MEMORY, initDatabase } from "../dist/db/database.js";

const account = { email: "cara@example.com", password: "correct horse", name: "Cara", role: "candidate" };

let db;
let server;
let base;

async function start(options = {}) {
  server = createApp({ db, ...options }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}/api`;
}

async function stop() {
  server.close();
  await once(server, "close");
}

beforeEach(async () => {
  db = initDatabase(IN_MEMORY);
  await start();
});

afterEach(async () => {
  await stop();
  db.close();
});

async function call(method, path, { cookie, body } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (body) headers["content-type"] = "application/json";

  const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  const text = await response.text();
  const setCookies = response.headers.getSetCookie();
  assert.ok(setCookies.length <= 1, "at most one cookie per response");
  const [setCookie] = setCookies;
  return { status: response.status, body: text ? JSON.parse(text) : undefined, setCookie, cookie: setCookie?.split(";")[0] };
}

const register = (changes = {}) => call("POST", "/auth/register", { body: { ...account, ...changes } });
const login = (changes = {}) =>
  call("POST", "/auth/login", { body: { email: account.email, password: account.password, ...changes } });

describe("accounts", () => {
  test("registering signs in with a protected cookie and stores no secrets in the clear", async () => {
    const created = await register();

    assert.equal(created.status, 201);
    assert.deepEqual(Object.keys(created.body.user).sort(), ["active", "createdAt", "email", "id", "name", "role"]);
    assert.match(created.setCookie, /HttpOnly/);
    assert.match(created.setCookie, /SameSite=Strict/);
    assert.doesNotMatch(created.setCookie, /Secure/);
    assert.equal((await call("GET", "/auth/me", { cookie: created.cookie })).body.user.email, account.email);
    assert.match(db.prepare("SELECT password_hash FROM users").get().password_hash, /^\$argon2id\$/);
    assert.notEqual(`session=${db.prepare("SELECT token_hash FROM sessions").get().token_hash}`, created.cookie);
  });

  test("the cookie is Secure when configured", async () => {
    await stop();
    await start({ secureCookies: true });

    assert.match((await register()).setCookie, /Secure/);
  });

  test("rejects invalid input and duplicate emails", async () => {
    for (const changes of [{ email: "nope" }, { password: "short" }, { name: " " }, { role: "admin" }, { id: 1 }]) {
      assert.equal((await register(changes)).status, 400, JSON.stringify(changes));
    }

    assert.equal((await register()).status, 201);
    assert.equal((await register({ email: "CARA@example.com" })).status, 409);
  });

  test("signs in and out, replacing and revoking sessions", async () => {
    const first = (await register()).cookie;
    const second = await call("POST", "/auth/login", {
      cookie: first,
      body: { email: account.email, password: account.password },
    });

    assert.equal(second.status, 200);
    assert.equal(second.body.user.passwordHash, undefined);
    assert.equal((await call("GET", "/auth/me", { cookie: first })).status, 401);
    assert.equal((await call("POST", "/auth/logout", { cookie: second.cookie })).status, 204);
    assert.equal((await call("GET", "/auth/me", { cookie: second.cookie })).status, 401);
  });

  test("answers a wrong password and an unknown email the same way", async () => {
    await register();
    const wrong = await login({ password: "wrong horse" });
    const unknown = await login({ email: "nobody@example.com" });

    assert.equal(wrong.status, 401);
    assert.deepEqual([unknown.status, unknown.body], [wrong.status, wrong.body]);
    assert.equal(wrong.setCookie, undefined);
  });

  test("rejects expired and forged sessions", async () => {
    const { cookie } = await register();

    assert.equal((await call("GET", "/auth/me", { cookie: "session=forged" })).status, 401);
    db.prepare("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'").run();
    assert.equal((await call("GET", "/auth/me", { cookie })).status, 401);
  });

  test("changes the name but not the role", async () => {
    const { cookie } = await register();
    const renamed = await call("PATCH", "/auth/me", { cookie, body: { name: "Cara B" } });

    assert.equal(renamed.body.user.name, "Cara B");
    assert.equal((await call("PATCH", "/auth/me", { cookie, body: { role: "recruiter" } })).status, 400);
    assert.equal((await call("PATCH", "/auth/me", { body: { name: "X" } })).status, 401);
  });
});

describe("protected actions", () => {
  const actions = [
    ["GET", "/recruiter/jobs", "recruiter"],
    ["POST", "/jobs", "recruiter"],
    ["PATCH", "/jobs/1", "recruiter"],
    ["DELETE", "/jobs/1", "recruiter"],
    ["GET", "/jobs/1/applications", "recruiter"],
    ["PATCH", "/applications/1", "recruiter"],
    ["POST", "/jobs/1/applications", "candidate"],
    ["GET", "/applications", "candidate"],
  ];

  test("reject visitors with 401 and the other role with 403", async () => {
    const cookies = {
      candidate: (await register()).cookie,
      recruiter: (await register({ email: "rita@example.com", role: "recruiter" })).cookie,
    };

    for (const [method, path, role] of actions) {
      const other = role === "recruiter" ? "candidate" : "recruiter";

      assert.equal((await call(method, path)).status, 401, `visitor ${method} ${path}`);
      assert.equal((await call(method, path, { cookie: cookies[other] })).status, 403, `${other} ${method} ${path}`);
    }
  });
});

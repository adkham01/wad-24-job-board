import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, describe, test } from "node:test";
import app, { createApp } from "../dist/app.js";
import { IN_MEMORY, initDatabase } from "../dist/db/database.js";

async function listen(server) {
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}/api/health`;
}

async function close(server) {
  server.close();
  await once(server, "close");
}

describe("without a database", () => {
  let server;
  let healthUrl;

  before(async () => {
    server = app.listen(0, "127.0.0.1");
    healthUrl = await listen(server);
  });

  after(() => close(server));

  test("GET /api/health responds with an ok status", async () => {
    const response = await fetch(healthUrl);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok" });
  });
});

describe("with a database", () => {
  let db;
  let server;
  let healthUrl;

  before(async () => {
    db = initDatabase(IN_MEMORY);
    server = createApp({ db }).listen(0, "127.0.0.1");
    healthUrl = await listen(server);
  });

  after(() => close(server));

  test("GET /api/health is ok while the database answers", async () => {
    const response = await fetch(healthUrl);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok" });
  });

  test("GET /api/health responds 503 when the database fails", async (t) => {
    t.mock.method(console, "error", () => undefined);
    db.close();

    const response = await fetch(healthUrl);

    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: "error" });
  });
});

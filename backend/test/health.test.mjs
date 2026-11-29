import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, test } from "node:test";
import app from "../dist/app.js";

let server;
let healthUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  healthUrl = `http://127.0.0.1:${server.address().port}/api/health`;
});

after(async () => {
  server.close();
  await once(server, "close");
});

test("GET /api/health responds with an ok status", async () => {
  const response = await fetch(healthUrl);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

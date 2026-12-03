import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { createApp } from "../dist/app.js";

async function listen(app) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

describe("with a frontend build", () => {
  let publicDir;
  let server;
  let baseUrl;

  before(async () => {
    publicDir = await mkdtemp(path.join(tmpdir(), "job-board-public-"));
    await writeFile(path.join(publicDir, "index.html"), "<app-root></app-root>");
    await writeFile(path.join(publicDir, "main.js"), "console.log('app');");
    ({ server, baseUrl } = await listen(createApp({ publicDir })));
  });

  after(async () => {
    server.close();
    await once(server, "close");
    await rm(publicDir, { recursive: true, force: true });
  });

  test("serves static assets", async () => {
    const response = await fetch(`${baseUrl}/main.js`);

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /javascript/);
  });

  test("serves index.html for client-side routes", async () => {
    const response = await fetch(`${baseUrl}/jobs/42`);

    assert.equal(response.status, 200);
    assert.equal(await response.text(), "<app-root></app-root>");
  });

  test("returns JSON 404 for unknown API routes", async () => {
    const response = await fetch(`${baseUrl}/api/missing`);

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Not found" });
  });
});

describe("without a frontend build", () => {
  let server;
  let baseUrl;

  before(async () => {
    ({ server, baseUrl } = await listen(createApp({ publicDir: "/nonexistent" })));
  });

  after(async () => {
    server.close();
    await once(server, "close");
  });

  test("does not serve page routes", async () => {
    const response = await fetch(`${baseUrl}/jobs`);

    assert.equal(response.status, 404);
  });
});

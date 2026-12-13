import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { loadConfig } from "../dist/config.js";

test("uses defaults when variables are unset", () => {
  const config = loadConfig({});

  assert.equal(config.host, "0.0.0.0");
  assert.equal(config.port, 3000);
  assert.ok(config.dbPath.endsWith(path.join("data", "job-board.sqlite")));
  assert.ok(config.publicDir.endsWith("public"));
});

test("reads values from the environment", () => {
  const config = loadConfig({
    HOST: "127.0.0.1",
    PORT: "8080",
    DB_PATH: "/data/job-board.sqlite",
    PUBLIC_DIR: "/srv/public",
    COOKIE_SECURE: "true",
  });

  assert.deepEqual(config, {
    host: "127.0.0.1",
    port: 8080,
    dbPath: "/data/job-board.sqlite",
    publicDir: "/srv/public",
    secureCookies: true,
  });
});

test("rejects an invalid port", () => {
  assert.throws(() => loadConfig({ PORT: "70000" }), /PORT must be an integer/);
  assert.throws(() => loadConfig({ PORT: "abc" }), /PORT must be an integer/);
});

test("rejects an invalid cookie flag", () => {
  assert.throws(() => loadConfig({ COOKIE_SECURE: "yes" }), /COOKIE_SECURE must be true or false/);
});

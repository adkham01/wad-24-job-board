import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { IN_MEMORY, initDatabase, openDatabase, transaction } from "../dist/db/database.js";
import { migrate, migrations, schemaVersion } from "../dist/db/migrations.js";

function tableNames(db) {
  return db
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => row.name);
}

describe("migrations", () => {
  test("create the schema in an empty database", () => {
    const db = openDatabase(IN_MEMORY);

    assert.deepEqual(migrate(db), [1, 2, 3, 4, 5]);
    assert.equal(schemaVersion(db), migrations.at(-1).version);
    assert.deepEqual(tableNames(db), ["applications", "audit_events", "categories", "job_skills", "jobs", "notes", "sessions", "skills", "user_skills", "users"]);
    db.close();
  });

  test("do nothing when the database is up to date", () => {
    const db = initDatabase(IN_MEMORY);

    assert.deepEqual(migrate(db), []);
    db.close();
  });

  test("apply only newer migrations", () => {
    const db = initDatabase(IN_MEMORY);
    const next = { version: 6, name: "add extras", sql: "CREATE TABLE extras (id INTEGER PRIMARY KEY)" };

    assert.deepEqual(migrate(db, [...migrations, next]), [6]);
    assert.equal(schemaVersion(db), 6);
    assert.ok(tableNames(db).includes("extras"));
    db.close();
  });

  test("roll back a failing migration", () => {
    const db = initDatabase(IN_MEMORY);
    const broken = {
      version: 6,
      name: "broken",
      sql: "CREATE TABLE extras (id INTEGER PRIMARY KEY); INSERT INTO missing VALUES (1);",
    };

    assert.throws(() => migrate(db, [...migrations, broken]), /no such table: missing/);
    assert.equal(schemaVersion(db), 5);
    assert.ok(!tableNames(db).includes("extras"));
    db.close();
  });

  test("refuse a database newer than the application", () => {
    const db = openDatabase(IN_MEMORY);
    db.exec("PRAGMA user_version = 99");

    assert.throws(() => migrate(db), /schema version 99 is newer/);
    db.close();
  });
});

describe("rebuilding the users table", () => {
  test("keeps jobs, applications, and sessions", () => {
    const db = openDatabase(IN_MEMORY);
    migrate(db, migrations.slice(0, 2));
    db.exec(`
      INSERT INTO users (id, email, password_hash, name, role) VALUES
        (1, 'r@example.com', 'h', 'R', 'recruiter'), (2, 'c@example.com', 'h', 'C', 'candidate');
      INSERT INTO jobs (id, recruiter_id, title, company, location, workplace, employment_type, description)
        VALUES (1, 1, 'Engineer', 'Acme', 'Berlin', 'remote', 'full_time', 'Build');
      INSERT INTO applications (job_id, candidate_id) VALUES (1, 2);
      INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('t', 2, '2999-01-01');
    `);

    migrate(db);

    for (const [table, rows] of [["users", 2], ["jobs", 1], ["applications", 1], ["sessions", 1]]) {
      assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, rows, table);
    }
    assert.throws(() => db.exec("INSERT INTO applications (job_id, candidate_id) VALUES (1, 99)"), /FOREIGN KEY/);
    assert.equal(db.prepare("SELECT stage FROM applications").get().stage, "new");
    assert.equal(db.prepare("SELECT c.name FROM jobs j JOIN categories c ON c.id = j.category_id").get().name, "Other");
    db.close();
  });
});

describe("schema constraints", () => {
  let db;

  before(() => {
    db = initDatabase(IN_MEMORY);
    db.exec(`
      INSERT INTO users (id, email, password_hash, name, role)
      VALUES (1, 'rita@example.com', 'hash', 'Rita', 'recruiter');
      INSERT INTO categories (id, name) VALUES (1, 'IT');
    `);
  });

  after(() => db.close());

  test("enforce foreign keys", () => {
    assert.throws(
      () =>
        db.exec(`
          INSERT INTO jobs (recruiter_id, category_id, deadline, title, company, location, workplace, employment_type, description)
          VALUES (42, 1, '2999-01-01', 'Engineer', 'Acme', 'Berlin', 'remote', 'full_time', 'Build things');
        `),
      /FOREIGN KEY constraint failed/,
    );
  });

  test("reject unknown roles and statuses", () => {
    assert.throws(
      () => db.exec("INSERT INTO users (email, password_hash, name, role) VALUES ('a@b.c', 'h', 'A', 'owner')"),
      /CHECK constraint failed/,
    );
    assert.throws(
      () =>
        db.exec(`
          INSERT INTO jobs (recruiter_id, category_id, deadline, title, company, location, workplace, employment_type, description, status)
          VALUES (1, 1, '2999-01-01', 'Engineer', 'Acme', 'Berlin', 'remote', 'full_time', 'Build things', 'archived');
        `),
      /CHECK constraint failed/,
    );
  });

  test("reject a salary range whose minimum exceeds its maximum", () => {
    assert.throws(
      () =>
        db.exec(`
          INSERT INTO jobs (recruiter_id, category_id, deadline, title, company, location, workplace, employment_type, description, salary_min, salary_max)
          VALUES (1, 1, '2999-01-01', 'Engineer', 'Acme', 'Berlin', 'remote', 'full_time', 'Build things', 90000, 50000);
        `),
      /CHECK constraint failed/,
    );
  });

  test("treat email addresses as case-insensitive", () => {
    assert.throws(
      () =>
        db.exec("INSERT INTO users (email, password_hash, name, role) VALUES ('RITA@example.com', 'h', 'R', 'candidate')"),
      /UNIQUE constraint failed/,
    );
  });
});

describe("transaction", () => {
  test("commits when the work succeeds and rolls back when it throws", () => {
    const db = initDatabase(IN_MEMORY);
    const insert = db.prepare("INSERT INTO users (email, password_hash, name, role) VALUES (?, 'h', 'N', 'candidate')");
    const count = () => db.prepare("SELECT count(*) AS n FROM users").get().n;

    transaction(db, () => insert.run("one@example.com"));
    assert.equal(count(), 1);

    assert.throws(() =>
      transaction(db, () => {
        insert.run("two@example.com");
        throw new Error("stop");
      }),
    );
    assert.equal(count(), 1);
    db.close();
  });
});

describe("a database file", () => {
  let dir;

  before(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "job-board-db-"));
  });

  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("is created with its directory and keeps its data across connections", () => {
    const dbPath = path.join(dir, "nested", "job-board.sqlite");

    const first = initDatabase(dbPath);
    first.exec("INSERT INTO users (email, password_hash, name, role) VALUES ('c@example.com', 'h', 'C', 'candidate')");
    first.close();

    assert.ok(existsSync(dbPath));

    const second = initDatabase(dbPath);
    assert.equal(second.prepare("SELECT journal_mode FROM pragma_journal_mode").get().journal_mode, "wal");
    assert.equal(second.prepare("SELECT count(*) AS n FROM users").get().n, 1);
    second.close();
  });
});

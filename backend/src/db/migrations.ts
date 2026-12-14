import type { DatabaseSync } from "node:sqlite";
import { transaction } from "./transaction.js";

export interface Migration {
  /** Consecutive, starting at 1. Stored in SQLite's `user_version` once applied. */
  version: number;
  name: string;
  sql: string;
}

/** ISO 8601 UTC with milliseconds, e.g. 2026-12-03T09:15:00.000Z. */
const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

/**
 * The schema, oldest first. Never edit a released migration: add a new one.
 * Each migration runs in a transaction together with its version update, with
 * foreign keys off so a table can be rebuilt without cascading deletes.
 */
export const migrations: readonly Migration[] = [
  {
    version: 1,
    name: "create users, jobs, and applications",
    sql: `
      CREATE TABLE users (
        id            INTEGER PRIMARY KEY,
        email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT    NOT NULL,
        name          TEXT    NOT NULL,
        role          TEXT    NOT NULL CHECK (role IN ('candidate', 'recruiter')),
        created_at    TEXT    NOT NULL DEFAULT ${NOW}
      ) STRICT;

      CREATE TABLE jobs (
        id              INTEGER PRIMARY KEY,
        recruiter_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        title           TEXT    NOT NULL,
        company         TEXT    NOT NULL,
        location        TEXT    NOT NULL,
        workplace       TEXT    NOT NULL CHECK (workplace IN ('on_site', 'hybrid', 'remote')),
        employment_type TEXT    NOT NULL
                        CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'internship')),
        description     TEXT    NOT NULL,
        salary_min      INTEGER CHECK (salary_min >= 0),
        salary_max      INTEGER CHECK (salary_max >= 0),
        status          TEXT    NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'published', 'closed')),
        created_at      TEXT    NOT NULL DEFAULT ${NOW},
        updated_at      TEXT    NOT NULL DEFAULT ${NOW},
        CHECK (salary_min IS NULL OR salary_max IS NULL OR salary_min <= salary_max)
      ) STRICT;

      CREATE INDEX jobs_recruiter_id ON jobs (recruiter_id);
      CREATE INDEX jobs_status_created_at ON jobs (status, created_at);

      CREATE TABLE applications (
        id           INTEGER PRIMARY KEY,
        job_id       INTEGER NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
        candidate_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        cover_letter TEXT    NOT NULL DEFAULT '',
        status       TEXT    NOT NULL DEFAULT 'submitted'
                     CHECK (status IN ('submitted', 'in_review', 'interview', 'rejected', 'accepted')),
        created_at   TEXT    NOT NULL DEFAULT ${NOW},
        updated_at   TEXT    NOT NULL DEFAULT ${NOW},
        UNIQUE (job_id, candidate_id)
      ) STRICT;

      CREATE INDEX applications_candidate_id ON applications (candidate_id);
    `,
  },
  {
    version: 2,
    name: "create sessions",
    sql: `
      CREATE TABLE sessions (
        token_hash TEXT    PRIMARY KEY,
        user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        expires_at TEXT    NOT NULL
      ) STRICT;

      CREATE INDEX sessions_user_id ON sessions (user_id);
    `,
  },
  {
    version: 3,
    name: "add the administrator role and disabled accounts",
    // SQLite cannot change a CHECK constraint, so the table is rebuilt.
    sql: `
      CREATE TABLE users_new (
        id            INTEGER PRIMARY KEY,
        email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT    NOT NULL,
        name          TEXT    NOT NULL,
        role          TEXT    NOT NULL CHECK (role IN ('candidate', 'recruiter', 'admin')),
        active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
        created_at    TEXT    NOT NULL DEFAULT ${NOW}
      ) STRICT;

      INSERT INTO users_new (id, email, password_hash, name, role, created_at)
      SELECT id, email, password_hash, name, role, created_at FROM users;

      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `,
  },
  {
    version: 4,
    name: "create categories and skills",
    sql: `
      CREATE TABLE categories (
        id   INTEGER PRIMARY KEY,
        name TEXT    NOT NULL UNIQUE COLLATE NOCASE
      ) STRICT;

      CREATE TABLE skills (
        id   INTEGER PRIMARY KEY,
        name TEXT    NOT NULL UNIQUE COLLATE NOCASE
      ) STRICT;

      CREATE TABLE user_skills (
        user_id  INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        skill_id INTEGER NOT NULL REFERENCES skills (id) ON DELETE RESTRICT,
        PRIMARY KEY (user_id, skill_id)
      ) STRICT;

      CREATE INDEX user_skills_skill_id ON user_skills (skill_id);
    `,
  },
  {
    version: 5,
    name: "job categories, deadlines, and skills; application stages, notes, and audit log",
    // Jobs that already exist get the category "Other" and 30 more days.
    sql: `
      INSERT OR IGNORE INTO categories (name) SELECT 'Other' WHERE EXISTS (SELECT 1 FROM jobs);

      CREATE TABLE jobs_new (
        id              INTEGER PRIMARY KEY,
        recruiter_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        category_id     INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
        title           TEXT    NOT NULL,
        company         TEXT    NOT NULL,
        location        TEXT    NOT NULL,
        workplace       TEXT    NOT NULL CHECK (workplace IN ('on_site', 'hybrid', 'remote')),
        employment_type TEXT    NOT NULL
                        CHECK (employment_type IN ('full_time', 'part_time', 'contract', 'internship')),
        description     TEXT    NOT NULL,
        salary_min      INTEGER CHECK (salary_min >= 0),
        salary_max      INTEGER CHECK (salary_max >= 0),
        deadline        TEXT    NOT NULL CHECK (deadline GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        status          TEXT    NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'published', 'closed')),
        created_at      TEXT    NOT NULL DEFAULT ${NOW},
        updated_at      TEXT    NOT NULL DEFAULT ${NOW},
        CHECK (salary_min IS NULL OR salary_max IS NULL OR salary_min <= salary_max)
      ) STRICT;

      INSERT INTO jobs_new (id, recruiter_id, category_id, title, company, location, workplace, employment_type,
                            description, salary_min, salary_max, deadline, status, created_at, updated_at)
      SELECT id, recruiter_id, (SELECT id FROM categories WHERE name = 'Other'), title, company, location,
             workplace, employment_type, description, salary_min, salary_max, date('now', '+30 days'), status,
             created_at, updated_at
      FROM jobs;

      DROP TABLE jobs;
      ALTER TABLE jobs_new RENAME TO jobs;
      CREATE INDEX jobs_recruiter_id ON jobs (recruiter_id);
      CREATE INDEX jobs_category_id ON jobs (category_id);
      CREATE INDEX jobs_status_created_at ON jobs (status, created_at);

      CREATE TABLE job_skills (
        job_id   INTEGER NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
        skill_id INTEGER NOT NULL REFERENCES skills (id) ON DELETE RESTRICT,
        PRIMARY KEY (job_id, skill_id)
      ) STRICT;

      CREATE INDEX job_skills_skill_id ON job_skills (skill_id);

      CREATE TABLE applications_new (
        id           INTEGER PRIMARY KEY,
        job_id       INTEGER NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
        candidate_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        cover_letter TEXT    NOT NULL DEFAULT '',
        stage        TEXT    NOT NULL DEFAULT 'new'
                     CHECK (stage IN ('new', 'screening', 'interview', 'offer', 'hired', 'rejected')),
        withdrawn_at TEXT,
        created_at   TEXT    NOT NULL DEFAULT ${NOW},
        updated_at   TEXT    NOT NULL DEFAULT ${NOW},
        UNIQUE (job_id, candidate_id)
      ) STRICT;

      INSERT INTO applications_new (id, job_id, candidate_id, cover_letter, stage, created_at, updated_at)
      SELECT id, job_id, candidate_id, cover_letter,
             CASE status WHEN 'submitted' THEN 'new' WHEN 'in_review' THEN 'screening'
                         WHEN 'accepted' THEN 'hired' ELSE status END,
             created_at, updated_at
      FROM applications;

      DROP TABLE applications;
      ALTER TABLE applications_new RENAME TO applications;
      CREATE INDEX applications_candidate_id ON applications (candidate_id);

      CREATE TABLE notes (
        id             INTEGER PRIMARY KEY,
        application_id INTEGER NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
        author_id      INTEGER NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
        text           TEXT    NOT NULL,
        created_at     TEXT    NOT NULL DEFAULT ${NOW}
      ) STRICT;

      CREATE INDEX notes_application_id ON notes (application_id);

      CREATE TABLE audit_events (
        id             INTEGER PRIMARY KEY,
        application_id INTEGER NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
        actor_id       INTEGER NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
        action         TEXT    NOT NULL CHECK (action IN ('applied', 'stage_changed', 'note_added', 'withdrawn')),
        from_stage     TEXT,
        to_stage       TEXT,
        created_at     TEXT    NOT NULL DEFAULT ${NOW}
      ) STRICT;

      CREATE INDEX audit_events_application_id ON audit_events (application_id);
    `,
  },
];

export function schemaVersion(db: DatabaseSync): number {
  const row = db.prepare("PRAGMA user_version").get();
  return Number(row?.user_version ?? 0);
}

/**
 * Applies every migration newer than the database's schema version.
 * Returns the versions that were applied.
 */
export function migrate(db: DatabaseSync, all: readonly Migration[] = migrations): number[] {
  const latest = all.at(-1)?.version ?? 0;
  const current = schemaVersion(db);

  if (current > latest) {
    throw new Error(
      `Database schema version ${String(current)} is newer than this application supports (${String(latest)})`,
    );
  }

  const applied: number[] = [];

  for (const migration of all) {
    if (migration.version <= current) {
      continue;
    }

    // SQLite ignores this pragma inside a transaction, so it is set around it.
    db.exec("PRAGMA foreign_keys = OFF");

    try {
      transaction(db, () => {
        db.exec(migration.sql);

        if (db.prepare("PRAGMA foreign_key_check").get()) {
          throw new Error(`Migration ${String(migration.version)} leaves broken references`);
        }

        // PRAGMA does not accept bound parameters; the version is a trusted integer.
        db.exec(`PRAGMA user_version = ${String(migration.version)}`);
      });
    } finally {
      db.exec("PRAGMA foreign_keys = ON");
    }

    applied.push(migration.version);
  }

  return applied;
}

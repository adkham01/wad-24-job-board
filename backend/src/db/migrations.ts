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
 * Each migration runs in a transaction together with its version update.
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

    transaction(db, () => {
      db.exec(migration.sql);
      // PRAGMA does not accept bound parameters; the version is a trusted integer.
      db.exec(`PRAGMA user_version = ${String(migration.version)}`);
    });
    applied.push(migration.version);
  }

  return applied;
}

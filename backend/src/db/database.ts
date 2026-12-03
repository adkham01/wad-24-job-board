import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./migrations.js";

export type Database = DatabaseSync;

/** SQLite's name for a private database that lives only in memory, used by tests. */
export const IN_MEMORY = ":memory:";

/**
 * Opens a SQLite connection with the settings the application relies on.
 * The caller owns the connection and must close it.
 */
export function openDatabase(dbPath: string): Database {
  if (dbPath !== IN_MEMORY) {
    // SQLite creates the database file but not its directory.
    mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);

  try {
    db.exec("PRAGMA foreign_keys = ON");
    db.exec("PRAGMA busy_timeout = 5000");

    if (dbPath !== IN_MEMORY) {
      // Readers do not block the writer; the application has one writer process.
      db.exec("PRAGMA journal_mode = WAL");
    }
  } catch (error) {
    db.close();
    throw error;
  }

  return db;
}

/** Opens the database and applies any pending migrations. */
export function initDatabase(dbPath: string): Database {
  const db = openDatabase(dbPath);

  try {
    migrate(db);
  } catch (error) {
    db.close();
    throw error;
  }

  return db;
}

export { transaction } from "./transaction.js";

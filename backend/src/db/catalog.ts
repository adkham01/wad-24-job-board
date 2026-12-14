import type { DatabaseSync } from "node:sqlite";

/** Categories and skills: dictionaries of unique names kept by administrators. */
export type CatalogKind = "categories" | "skills";

export interface CatalogEntry {
  id: number;
  name: string;
}

// Table names cannot be bound parameters; `CatalogKind` limits them to these two.

export function listEntries(db: DatabaseSync, kind: CatalogKind): CatalogEntry[] {
  const rows = db.prepare(`SELECT id, name FROM ${kind} ORDER BY name COLLATE NOCASE`).all();
  return rows.map((row) => ({ id: Number(row.id), name: String(row.name) }));
}

export function findEntry(db: DatabaseSync, kind: CatalogKind, id: number): CatalogEntry | undefined {
  const row = db.prepare(`SELECT id, name FROM ${kind} WHERE id = ?`).get(id);
  return row && { id: Number(row.id), name: String(row.name) };
}

/** Throws a UNIQUE constraint error if the name is taken. */
export function createEntry(db: DatabaseSync, kind: CatalogKind, name: string): CatalogEntry {
  const result = db.prepare(`INSERT INTO ${kind} (name) VALUES (?)`).run(name);
  return { id: Number(result.lastInsertRowid), name };
}

/** Throws a UNIQUE constraint error if the name is taken. */
export function renameEntry(db: DatabaseSync, kind: CatalogKind, id: number, name: string): void {
  db.prepare(`UPDATE ${kind} SET name = ? WHERE id = ?`).run(name, id);
}

export function deleteEntry(db: DatabaseSync, kind: CatalogKind, id: number): void {
  db.prepare(`DELETE FROM ${kind} WHERE id = ?`).run(id);
}

/** Whether a profile or job refers to the entry. */
export function isEntryInUse(db: DatabaseSync, kind: CatalogKind, id: number): boolean {
  const query =
    kind === "skills"
      ? "SELECT 1 FROM user_skills WHERE skill_id = :id UNION SELECT 1 FROM job_skills WHERE skill_id = :id"
      : "SELECT 1 FROM jobs WHERE category_id = :id";

  return db.prepare(query).get({ id }) !== undefined;
}

export function listUserSkills(db: DatabaseSync, userId: number): CatalogEntry[] {
  const rows = db
    .prepare(
      `SELECT s.id, s.name FROM skills s JOIN user_skills u ON u.skill_id = s.id
       WHERE u.user_id = ? ORDER BY s.name COLLATE NOCASE`,
    )
    .all(userId);

  return rows.map((row) => ({ id: Number(row.id), name: String(row.name) }));
}

/** Call inside a transaction: the old set is removed before the new one is added. */
export function replaceUserSkills(db: DatabaseSync, userId: number, skillIds: readonly number[]): void {
  db.prepare("DELETE FROM user_skills WHERE user_id = ?").run(userId);
  const add = db.prepare("INSERT INTO user_skills (user_id, skill_id) VALUES (?, ?)");

  for (const skillId of skillIds) {
    add.run(userId, skillId);
  }
}

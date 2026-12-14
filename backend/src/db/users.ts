import type { DatabaseSync } from "node:sqlite";

export const USER_ROLES = ["candidate", "recruiter", "admin"] as const;
/** The roles a visitor may choose. Administrators are created by other means. */
export const PUBLIC_ROLES = ["candidate", "recruiter"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface User {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  /** A disabled account cannot sign in. */
  active: boolean;
  createdAt: string;
}

/** Only for signing in: everywhere else, use `User`, which leaves the hash out. */
export interface UserCredentials extends User {
  passwordHash: string;
}

export interface NewUser {
  email: string;
  /** A hash from a password-hashing library, never the password itself. */
  passwordHash: string;
  name: string;
  role: UserRole;
}

interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  name: string;
  role: UserRole;
  active: number;
  created_at: string;
}

const COLUMNS = "id, email, password_hash, name, role, active, created_at";

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    active: row.active === 1,
    createdAt: row.created_at,
  };
}

/** Throws a UNIQUE constraint error, see `isUniqueViolation`, if the email is taken. */
export function createUser(db: DatabaseSync, user: NewUser): User {
  const row = db
    .prepare(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES (:email, :passwordHash, :name, :role)
       RETURNING ${COLUMNS}`,
    )
    .get({ email: user.email.trim(), passwordHash: user.passwordHash, name: user.name.trim(), role: user.role }) as
    | UserRow
    | undefined;

  if (!row) {
    throw new Error("Inserting a user returned no row");
  }

  return toUser(row);
}

export function findUserById(db: DatabaseSync, id: number): User | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM users WHERE id = ?`).get(id) as UserRow | undefined;
  return row && toUser(row);
}

/** Looks a user up by email, ignoring case, for signing in. */
export function findUserCredentials(db: DatabaseSync, email: string): UserCredentials | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM users WHERE email = ?`).get(email.trim()) as UserRow | undefined;
  return row && { ...toUser(row), passwordHash: row.password_hash };
}

export function updateUserName(db: DatabaseSync, id: number, name: string): User | undefined {
  db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name.trim(), id);
  return findUserById(db, id);
}

export function listUsers(db: DatabaseSync): User[] {
  const rows = db.prepare(`SELECT ${COLUMNS} FROM users ORDER BY name COLLATE NOCASE, id`).all();
  return (rows as unknown as UserRow[]).map(toUser);
}

export function updateUserAccess(db: DatabaseSync, id: number, role: UserRole, active: boolean): void {
  db.prepare("UPDATE users SET role = ?, active = ? WHERE id = ?").run(role, active ? 1 : 0, id);
}

export function findPasswordHash(db: DatabaseSync, id: number): string | undefined {
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(id) as
    | { password_hash: string }
    | undefined;

  return row?.password_hash;
}

export function updatePasswordHash(db: DatabaseSync, id: number, passwordHash: string): void {
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(passwordHash, id);
}

/** The jobs the account owns, the applications it sent, and the notes and log entries it wrote. */
export function countUserRecords(
  db: DatabaseSync,
  id: number,
): { jobs: number; applications: number; authored: number } {
  return db
    .prepare(
      `SELECT (SELECT count(*) FROM jobs WHERE recruiter_id = :id) AS jobs,
              (SELECT count(*) FROM applications WHERE candidate_id = :id) AS applications,
              (SELECT count(*) FROM notes WHERE author_id = :id)
                + (SELECT count(*) FROM audit_events WHERE actor_id = :id) AS authored`,
    )
    .get({ id }) as { jobs: number; applications: number; authored: number };
}

export function deleteUser(db: DatabaseSync, id: number): void {
  db.prepare("DELETE FROM users WHERE id = ?").run(id);
}

import type { DatabaseSync } from "node:sqlite";

export const USER_ROLES = ["candidate", "recruiter"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface User {
  id: number;
  email: string;
  name: string;
  role: UserRole;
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
  created_at: string;
}

const COLUMNS = "id, email, password_hash, name, role, created_at";

function toUser(row: UserRow): User {
  return { id: row.id, email: row.email, name: row.name, role: row.role, createdAt: row.created_at };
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

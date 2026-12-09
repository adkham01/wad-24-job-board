import type { DatabaseSync } from "node:sqlite";
import { findUserById, type User } from "./users.js";

/** Sessions are keyed by a hash of the token, so a leaked database holds nothing usable as a cookie. */
export function createSession(db: DatabaseSync, tokenHash: string, userId: number, expiresAt: Date): void {
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(new Date().toISOString());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(
    tokenHash,
    userId,
    expiresAt.toISOString(),
  );
}

/** The signed-in user, unless the session is unknown or has expired. */
export function findSessionUser(db: DatabaseSync, tokenHash: string): User | undefined {
  const row = db
    .prepare("SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?")
    .get(tokenHash, new Date().toISOString()) as { user_id: number } | undefined;

  return row && findUserById(db, row.user_id);
}

export function deleteSession(db: DatabaseSync, tokenHash: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}

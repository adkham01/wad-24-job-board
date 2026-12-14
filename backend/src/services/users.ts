/** What an administrator may do to accounts. */
import type { DatabaseSync } from "node:sqlite";
import { deleteUserSessions } from "../db/sessions.js";
import { countUserRecords, deleteUser, findUserById, updateUserAccess, type User, type UserRole } from "../db/users.js";
import { ApiError } from "../errors.js";

export { listUsers } from "../db/users.js";

/**
 * Nobody changes their own role or status, or deletes themselves. The person
 * acting is an active administrator, so one always remains.
 */
function another(db: DatabaseSync, actorId: number, userId: number): User {
  if (actorId === userId) {
    throw new ApiError(409, "You cannot change your own access");
  }

  const user = findUserById(db, userId);

  if (!user) {
    throw new ApiError(404, "Account not found");
  }

  return user;
}

export function changeAccess(
  db: DatabaseSync,
  actorId: number,
  userId: number,
  changes: { role?: UserRole | undefined; active?: boolean | undefined },
): User {
  const user = another(db, actorId, userId);
  const role = changes.role ?? user.role;
  const active = changes.active ?? user.active;
  const records = countUserRecords(db, userId);

  if (role !== user.role && records.applications > 0 && role !== "candidate") {
    throw new ApiError(409, "This account has applications, so it must stay a candidate");
  }

  if (role !== user.role && records.jobs > 0 && role === "candidate") {
    throw new ApiError(409, "This account owns jobs, so it cannot become a candidate");
  }

  updateUserAccess(db, userId, role, active);

  if (!active) {
    deleteUserSessions(db, userId);
  }

  return { ...user, role, active };
}

export function removeAccount(db: DatabaseSync, actorId: number, userId: number): void {
  another(db, actorId, userId);
  const records = countUserRecords(db, userId);

  if (records.jobs > 0 || records.applications > 0 || records.authored > 0) {
    throw new ApiError(409, "This account has jobs, applications, or notes; disable it instead");
  }

  deleteUser(db, userId);
}

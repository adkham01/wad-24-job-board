import type { DatabaseSync } from "node:sqlite";
import { hash, verify } from "argon2";
import { findEntry, listUserSkills, replaceUserSkills, type CatalogEntry } from "../db/catalog.js";
import { deleteUserSessions } from "../db/sessions.js";
import { isUniqueViolation } from "../db/sql.js";
import { transaction } from "../db/transaction.js";
import {
  createUser,
  findPasswordHash,
  findUserById,
  findUserCredentials,
  updatePasswordHash,
  updateUserName,
  type User,
  type UserRole,
} from "../db/users.js";
import { ApiError } from "../errors.js";

export interface AccountInput {
  email: string;
  name: string;
  role: UserRole;
  password: string;
}

export async function createAccount(db: DatabaseSync, input: AccountInput): Promise<User> {
  const passwordHash = await hash(input.password);

  try {
    return createUser(db, { email: input.email, name: input.name, role: input.role, passwordHash });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, "An account with this email already exists");
    }

    throw error;
  }
}

// Verified when no account matches, so response time does not reveal which emails exist.
let decoy: Promise<string> | undefined;

export async function checkCredentials(db: DatabaseSync, email: string, password: string): Promise<User> {
  decoy ??= hash("no account has this password");
  const credentials = findUserCredentials(db, email);
  const matches = await verify(credentials?.passwordHash ?? (await decoy), password);

  if (!credentials || !matches) {
    throw new ApiError(401, "Wrong email or password");
  }

  // Told only to someone who knows the password.
  if (!credentials.active) {
    throw new ApiError(403, "This account is disabled");
  }

  const { id, name, role, active, createdAt } = credentials;
  return { id, email: credentials.email, name, role, active, createdAt };
}

export function rename(db: DatabaseSync, userId: number, name: string): User | undefined {
  return updateUserName(db, userId, name);
}

/** Changes the password and signs out every other session. */
export async function changePassword(
  db: DatabaseSync,
  userId: number,
  currentPassword: string,
  newPassword: string,
  keepTokenHash: string,
): Promise<void> {
  const stored = findPasswordHash(db, userId);

  // Not 401: the session is still good, only the typed password is wrong.
  if (!stored || !(await verify(stored, currentPassword))) {
    throw new ApiError(400, "The current password is wrong");
  }

  const passwordHash = await hash(newPassword);

  transaction(db, () => {
    updatePasswordHash(db, userId, passwordHash);
    deleteUserSessions(db, userId, keepTokenHash);
  });
}

export function skillsOf(db: DatabaseSync, userId: number): CatalogEntry[] {
  return listUserSkills(db, userId);
}

export function chooseSkills(db: DatabaseSync, userId: number, skillIds: number[]): CatalogEntry[] {
  return transaction(db, () => {
    if (!findUserById(db, userId)) {
      throw new ApiError(404, "Account not found");
    }

    if (skillIds.some((skillId) => !findEntry(db, "skills", skillId))) {
      throw new ApiError(400, "Unknown skill");
    }

    replaceUserSkills(db, userId, [...new Set(skillIds)]);
    return listUserSkills(db, userId);
  });
}

import type { Request } from "express";
import type { User, UserRole } from "../db/users.js";
import { ApiError } from "./errors.js";

/** Identifies who sent a request, or undefined for a visitor. Sign-in arrives in step 5. */
export type Authenticate = (request: Request) => User | undefined;

export function requireRole(authenticate: Authenticate, request: Request, role: UserRole): User {
  const user = authenticate(request);

  if (!user) {
    throw new ApiError(401, "Sign in required");
  }

  if (user.role !== role) {
    throw new ApiError(403, `Only a ${role} can do this`);
  }

  return user;
}

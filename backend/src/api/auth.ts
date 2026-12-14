import type { Request } from "express";
import type { User, UserRole } from "../db/users.js";
import { ApiError } from "../errors.js";

/** Identifies who sent a request, or undefined for a visitor. */
export type Authenticate = (request: Request) => User | undefined;

export function requireUser(authenticate: Authenticate, request: Request): User {
  const user = authenticate(request);

  if (!user) {
    throw new ApiError(401, "Sign in required");
  }

  return user;
}

const WHO: Record<UserRole, string> = { candidate: "a candidate", recruiter: "a recruiter", admin: "an administrator" };

export function requireRole(authenticate: Authenticate, request: Request, ...roles: UserRole[]): User {
  const user = requireUser(authenticate, request);

  if (!roles.includes(user.role)) {
    throw new ApiError(403, `Only ${roles.map((role) => WHO[role]).join(" or ")} can do this`);
  }

  return user;
}

import type { DatabaseSync } from "node:sqlite";
import { hash, verify } from "argon2";
import { Router } from "express";
import { isUniqueViolation } from "../db/sql.js";
import { createUser, findUserById, findUserCredentials, updateUserName, USER_ROLES } from "../db/users.js";
import type { Authenticate } from "./auth.js";
import { ApiError } from "./errors.js";
import { endSession, startSession } from "./session.js";
import { email, fields, oneOf, password, text } from "./validation.js";

export function accountRoutes(db: DatabaseSync, authenticate: Authenticate, secureCookies: boolean): Router {
  const router = Router();
  // Verified when no account matches, so response time does not reveal which emails exist.
  const decoyHash = hash("no account has this password");

  const signedIn = (...args: Parameters<Authenticate>) => {
    const user = authenticate(...args);

    if (!user) {
      throw new ApiError(401, "Sign in required");
    }

    return user;
  };

  router.use("/auth", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.post("/auth/register", async (request, response) => {
    const input = fields(request.body, ["email", "password", "name", "role"]);
    const newUser = {
      email: email(input.email),
      name: text(input.name, "name", 100),
      role: oneOf(input.role, "role", USER_ROLES),
    };
    const passwordHash = await hash(password(input.password));

    try {
      const user = createUser(db, { ...newUser, passwordHash });
      startSession(db, request, response, user.id, secureCookies);
      response.status(201).json({ user });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(409, "An account with this email already exists");
      }

      throw error;
    }
  });

  router.post("/auth/login", async (request, response) => {
    const input = fields(request.body, ["email", "password"]);
    const address = email(input.email);
    const given = password(input.password);
    const credentials = findUserCredentials(db, address);
    const matches = await verify(credentials?.passwordHash ?? (await decoyHash), given);

    if (!credentials || !matches) {
      throw new ApiError(401, "Wrong email or password");
    }

    startSession(db, request, response, credentials.id, secureCookies);
    response.json({ user: findUserById(db, credentials.id) });
  });

  router.post("/auth/logout", (request, response) => {
    endSession(db, request, response, secureCookies);
    response.status(204).end();
  });

  router.get("/auth/me", (request, response) => {
    response.json({ user: signedIn(request) });
  });

  router.patch("/auth/me", (request, response) => {
    const user = signedIn(request);
    const name = text(fields(request.body, ["name"]).name, "name", 100);

    response.json({ user: updateUserName(db, user.id, name) });
  });

  return router;
}

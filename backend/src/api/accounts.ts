import type { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import { PUBLIC_ROLES } from "../db/users.js";
import { ApiError } from "../errors.js";
import { changePassword, checkCredentials, chooseSkills, createAccount, rename, skillsOf } from "../services/accounts.js";
import { type Authenticate, requireUser } from "./auth.js";
import { endSession, sessionTokenHash, startSession } from "./session.js";
import { email, fields, idList, oneOf, password, text } from "./validation.js";

export function accountRoutes(db: DatabaseSync, authenticate: Authenticate, secureCookies: boolean): Router {
  const router = Router();

  router.use("/auth", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.post("/auth/register", async (request, response) => {
    const input = fields(request.body, ["email", "password", "name", "role"]);
    const user = await createAccount(db, {
      email: email(input.email),
      name: text(input.name, "name", 100),
      role: oneOf(input.role, "role", PUBLIC_ROLES),
      password: password(input.password),
    });

    startSession(db, request, response, user.id, secureCookies);
    response.status(201).json({ user });
  });

  router.post("/auth/login", async (request, response) => {
    const input = fields(request.body, ["email", "password"]);
    const user = await checkCredentials(db, email(input.email), password(input.password));

    startSession(db, request, response, user.id, secureCookies);
    response.json({ user });
  });

  router.post("/auth/logout", (request, response) => {
    endSession(db, request, response, secureCookies);
    response.status(204).end();
  });

  router.get("/auth/me", (request, response) => {
    response.json({ user: requireUser(authenticate, request) });
  });

  router.patch("/auth/me", (request, response) => {
    const user = requireUser(authenticate, request);
    const name = text(fields(request.body, ["name"]).name, "name", 100);

    response.json({ user: rename(db, user.id, name) });
  });

  router.put("/auth/me/password", async (request, response) => {
    const user = requireUser(authenticate, request);
    const input = fields(request.body, ["currentPassword", "newPassword"]);

    if (typeof input.currentPassword !== "string") {
      throw new ApiError(400, "currentPassword is required");
    }

    await changePassword(
      db,
      user.id,
      input.currentPassword,
      password(input.newPassword),
      sessionTokenHash(request) ?? "",
    );
    response.status(204).end();
  });

  router.get("/auth/me/skills", (request, response) => {
    response.json({ skills: skillsOf(db, requireUser(authenticate, request).id) });
  });

  router.put("/auth/me/skills", (request, response) => {
    const user = requireUser(authenticate, request);
    const skillIds = idList(fields(request.body, ["skillIds"]).skillIds, "skillIds", 100);

    response.json({ skills: chooseSkills(db, user.id, skillIds) });
  });

  return router;
}

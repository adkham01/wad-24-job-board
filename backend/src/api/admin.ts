import type { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { CatalogKind } from "../db/catalog.js";
import { USER_ROLES } from "../db/users.js";
import { createAccount } from "../services/accounts.js";
import { addEntry, changeEntry, listEntries, removeEntry } from "../services/catalog.js";
import { changeAccess, listUsers, removeAccount } from "../services/users.js";
import { type Authenticate, requireRole } from "./auth.js";
import { email, fields, flag, id, oneOf, optional, password, text } from "./validation.js";

const KINDS: readonly CatalogKind[] = ["categories", "skills"];

export function adminRoutes(db: DatabaseSync, authenticate: Authenticate): Router {
  const router = Router();

  router.get("/admin/users", (request, response) => {
    requireRole(authenticate, request, "admin");
    response.json({ users: listUsers(db) });
  });

  router.post("/admin/users", async (request, response) => {
    requireRole(authenticate, request, "admin");
    const input = fields(request.body, ["email", "password", "name", "role"]);
    const user = await createAccount(db, {
      email: email(input.email),
      name: text(input.name, "name", 100),
      role: oneOf(input.role, "role", USER_ROLES),
      password: password(input.password),
    });

    response.status(201).json({ user });
  });

  router.patch("/admin/users/:id", (request, response) => {
    const admin = requireRole(authenticate, request, "admin");
    const input = fields(request.body, ["role", "active"]);
    const changes = {
      role: optional(input.role, (value) => oneOf(value, "role", USER_ROLES)),
      active: optional(input.active, (value) => flag(value, "active")),
    };

    response.json({ user: changeAccess(db, admin.id, id(request.params.id), changes) });
  });

  router.delete("/admin/users/:id", (request, response) => {
    const admin = requireRole(authenticate, request, "admin");

    removeAccount(db, admin.id, id(request.params.id));
    response.status(204).end();
  });

  for (const kind of KINDS) {
    const entryName = (body: unknown) => text(fields(body, ["name"]).name, "name", 60);

    // Anyone may read the dictionaries: forms and filters need them.
    router.get(`/${kind}`, (_request, response) => {
      response.json({ [kind]: listEntries(db, kind) });
    });

    router.post(`/admin/${kind}`, (request, response) => {
      requireRole(authenticate, request, "admin");
      response.status(201).json({ entry: addEntry(db, kind, entryName(request.body)) });
    });

    router.patch(`/admin/${kind}/:id`, (request, response) => {
      requireRole(authenticate, request, "admin");
      response.json({ entry: changeEntry(db, kind, id(request.params.id), entryName(request.body)) });
    });

    router.delete(`/admin/${kind}/:id`, (request, response) => {
      requireRole(authenticate, request, "admin");
      removeEntry(db, kind, id(request.params.id));
      response.status(204).end();
    });
  }

  return router;
}

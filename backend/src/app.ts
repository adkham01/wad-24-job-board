import { existsSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import express, { type Express } from "express";
import { accountRoutes } from "./api/accounts.js";
import { adminRoutes } from "./api/admin.js";
import { applicationRoutes } from "./api/applications.js";
import type { Authenticate } from "./api/auth.js";
import { errorHandler } from "./api/errors.js";
import { jobRoutes } from "./api/jobs.js";
import { sessionAuthentication } from "./api/session.js";

export interface AppOptions {
  /** Directory with the compiled Angular application. Skipped when it does not exist. */
  publicDir?: string;
  /** When given, serves the API and checks in the health check that the database answers. */
  db?: DatabaseSync;
  /** Defaults to the session cookie. Tests of other rules replace it. */
  authenticate?: Authenticate;
  /** Send the session cookie over HTTPS only. */
  secureCookies?: boolean;
}

export function createApp({ publicDir, db, authenticate, secureCookies = false }: AppOptions = {}): Express {
  const app = express();

  app.disable("x-powered-by");

  app.get("/api/health", (_request, response) => {
    try {
      db?.prepare("SELECT 1").get();
    } catch (error) {
      console.error("Health check: database query failed", error);
      response.status(503).json({ status: "error" });
      return;
    }

    response.status(200).json({ status: "ok" });
  });

  if (db) {
    const identify = authenticate ?? sessionAuthentication(db);

    app.use(
      "/api",
      express.json(),
      accountRoutes(db, identify, secureCookies),
      jobRoutes(db, identify),
      applicationRoutes(db, identify),
      adminRoutes(db, identify),
    );
  }

  app.use("/api", (_request, response) => {
    response.status(404).json({ error: "Not found" });
  });

  if (publicDir && existsSync(path.join(publicDir, "index.html"))) {
    app.use(express.static(publicDir, { index: false }));

    // Let the Angular router handle every other page request.
    app.get("/{*path}", (_request, response) => {
      response.sendFile(path.join(publicDir, "index.html"));
    });
  }

  app.use(errorHandler);

  return app;
}

export default createApp();

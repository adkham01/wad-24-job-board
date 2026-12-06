import { existsSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import express, { type Express } from "express";
import { applicationRoutes } from "./api/applications.js";
import type { Authenticate } from "./api/auth.js";
import { errorHandler } from "./api/errors.js";
import { jobRoutes } from "./api/jobs.js";

export interface AppOptions {
  /** Directory with the compiled Angular application. Skipped when it does not exist. */
  publicDir?: string;
  /** When given, serves the API and checks in the health check that the database answers. */
  db?: DatabaseSync;
  /** Defaults to treating every request as a visitor's. */
  authenticate?: Authenticate;
}

export function createApp({ publicDir, db, authenticate = () => undefined }: AppOptions = {}): Express {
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
    app.use("/api", express.json(), jobRoutes(db, authenticate), applicationRoutes(db, authenticate));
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

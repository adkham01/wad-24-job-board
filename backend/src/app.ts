import { existsSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import express, { type Express } from "express";

export interface AppOptions {
  /** Directory with the compiled Angular application. Skipped when it does not exist. */
  publicDir?: string;
  /** When given, the health check also checks that the database answers. */
  db?: DatabaseSync;
}

export function createApp({ publicDir, db }: AppOptions = {}): Express {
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

  return app;
}

export default createApp();

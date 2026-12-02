import { mkdirSync } from "node:fs";
import path from "node:path";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

const config = loadConfig();

// SQLite creates the database file but not its directory.
mkdirSync(path.dirname(config.dbPath), { recursive: true });

const app = createApp({ publicDir: config.publicDir });

const server = app.listen(config.port, config.host, () => {
  console.info(`Job Board API listening on http://${config.host}:${String(config.port)}`);
  console.info(`SQLite database path: ${config.dbPath}`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.info(`Received ${signal}; shutting down`);
  server.close((error) => {
    process.exitCode = error ? 1 : 0;
  });
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

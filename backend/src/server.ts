import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { initDatabase } from "./db/database.js";
import { schemaVersion } from "./db/migrations.js";

const config = loadConfig();

// Creates the database on first start and applies pending migrations before serving requests.
const db = initDatabase(config.dbPath);

const app = createApp({ publicDir: config.publicDir, db, secureCookies: config.secureCookies });

const server = app.listen(config.port, config.host, () => {
  console.info(`Job Board API listening on http://${config.host}:${String(config.port)}`);
  console.info(`SQLite database: ${config.dbPath} (schema version ${String(schemaVersion(db))})`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.info(`Received ${signal}; shutting down`);
  server.close((error) => {
    db.close();
    process.exitCode = error ? 1 : 0;
  });
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

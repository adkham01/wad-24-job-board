import path from "node:path";
import { fileURLToPath } from "node:url";

export interface Config {
  host: string;
  port: number;
  dbPath: string;
  publicDir: string;
  secureCookies: boolean;
}

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Treats an empty variable the same as an unset one. */
function setting(value: string | undefined, fallback: string): string {
  return value === undefined || value === "" ? fallback : value;
}

function parsePort(value: string | undefined): number {
  const port = Number(value ?? 3000);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`PORT must be an integer between 1 and 65535; received "${String(value)}"`);
  }

  return port;
}

function parseFlag(name: string, value: string | undefined): boolean {
  const flag = setting(value, "false");

  if (flag !== "true" && flag !== "false") {
    throw new Error(`${name} must be true or false; received "${flag}"`);
  }

  return flag === "true";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    host: setting(env.HOST, "0.0.0.0"),
    port: parsePort(env.PORT),
    dbPath: path.resolve(setting(env.DB_PATH, path.join(backendRoot, "data", "job-board.sqlite"))),
    publicDir: path.resolve(setting(env.PUBLIC_DIR, path.join(backendRoot, "public"))),
    secureCookies: parseFlag("COOKIE_SECURE", env.COOKIE_SECURE),
  };
}

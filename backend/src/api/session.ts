import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { CookieOptions, Request, Response } from "express";
import { createSession, deleteSession, findSessionUser } from "../db/sessions.js";
import type { Authenticate } from "./auth.js";

const COOKIE = "session";
const LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** `SameSite=Strict` keeps other sites from sending requests as the signed-in user. */
function cookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, sameSite: "strict", secure, path: "/" };
}

function hash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function sentToken(request: Request): string | undefined {
  const pair = request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));

  return pair?.slice(COOKIE.length + 1);
}

/** Identifies the request's own session in the database. */
export function sessionTokenHash(request: Request): string | undefined {
  const token = sentToken(request);
  return token ? hash(token) : undefined;
}

export function sessionAuthentication(db: DatabaseSync): Authenticate {
  return (request) => {
    const token = sentToken(request);
    return token ? findSessionUser(db, hash(token)) : undefined;
  };
}

function revoke(db: DatabaseSync, request: Request): void {
  const token = sentToken(request);

  if (token) {
    deleteSession(db, hash(token));
  }
}

export function endSession(db: DatabaseSync, request: Request, response: Response, secure: boolean): void {
  revoke(db, request);
  response.clearCookie(COOKIE, cookieOptions(secure));
}

/** Replaces any session the browser already had with a new one for this user. */
export function startSession(
  db: DatabaseSync,
  request: Request,
  response: Response,
  userId: number,
  secure: boolean,
): void {
  revoke(db, request);

  const token = randomBytes(32).toString("base64url");
  createSession(db, hash(token), userId, new Date(Date.now() + LIFETIME_MS));
  response.cookie(COOKIE, token, { ...cookieOptions(secure), maxAge: LIFETIME_MS });
}

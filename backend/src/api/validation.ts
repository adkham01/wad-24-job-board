import { ApiError } from "./errors.js";

export type Fields = Record<string, unknown>;

/** Checks that a body or query is an object with no fields other than the allowed ones. */
export function fields(value: unknown, allowed: readonly string[]): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ApiError(400, "Expected a JSON object");
  }

  const unknown = Object.keys(value).find((key) => !allowed.includes(key));

  if (unknown !== undefined) {
    throw new ApiError(400, `Unknown field "${unknown}"`);
  }

  return value as Fields;
}

/** A trimmed, non-empty string of at most `max` characters. */
export function text(value: unknown, name: string, max: number): string {
  const trimmed = typeof value === "string" ? value.trim() : "";

  if (trimmed === "" || trimmed.length > max) {
    throw new ApiError(400, `${name} must be text of 1 to ${String(max)} characters`);
  }

  return trimmed;
}

export function oneOf<T extends string>(value: unknown, name: string, allowed: readonly T[]): T {
  if (!allowed.includes(value as T)) {
    throw new ApiError(400, `${name} must be one of: ${allowed.join(", ")}`);
  }

  return value as T;
}

export function salary(value: unknown, name: string): number | null {
  if (value === null) {
    return null;
  }

  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new ApiError(400, `${name} must be a whole number of 0 or more, or null`);
  }

  return value;
}

/** Applies `parse` only when the value was sent. */
export function optional<T>(value: unknown, parse: (value: unknown) => T): T | undefined {
  return value === undefined ? undefined : parse(value);
}

/** A record id from the URL. Anything else cannot match a record, so it is not found. */
export function id(value: unknown): number {
  const parsed = typeof value === "string" && /^[1-9]\d*$/.test(value) ? Number(value) : NaN;

  if (!Number.isSafeInteger(parsed)) {
    throw new ApiError(404, "Not found");
  }

  return parsed;
}

export function email(value: unknown): string {
  const address = text(value, "email", 254);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    throw new ApiError(400, "email must be a valid email address");
  }

  return address;
}

/** Not trimmed: spaces are part of a password. */
export function password(value: unknown): string {
  if (typeof value !== "string" || value.length < 8 || value.length > 128) {
    throw new ApiError(400, "password must be 8 to 128 characters");
  }

  return value;
}

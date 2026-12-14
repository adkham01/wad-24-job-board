import { ApiError } from "../errors.js";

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

export function flag(value: unknown, name: string): boolean {
  if (typeof value !== "boolean") {
    throw new ApiError(400, `${name} must be true or false`);
  }

  return value;
}

/** A list of record ids from a JSON body. */
export function idList(value: unknown, name: string, max: number): number[] {
  const valid = (item: unknown) => typeof item === "number" && Number.isSafeInteger(item) && item > 0;

  if (!Array.isArray(value) || value.length > max || !value.every(valid)) {
    throw new ApiError(400, `${name} must be a list of at most ${String(max)} ids`);
  }

  return value as number[];
}

/** A calendar day, as YYYY-MM-DD. */
export function day(value: unknown, name: string): string {
  const parsed = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value) : undefined;

  // The round trip refuses days that do not exist, such as 30 February.
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, `${name} must be a date as YYYY-MM-DD`);
  }

  return value;
}

/** A record id from a JSON body. */
export function reference(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new ApiError(400, `${name} is required`);
  }

  return value;
}

/** A whole number from a query string, between `min` and `max`. */
export function queryNumber(value: unknown, name: string, min: number, max: number): number {
  const parsed = typeof value === "string" && /^\d{1,15}$/.test(value) ? Number(value) : NaN;

  if (!(parsed >= min && parsed <= max)) {
    throw new ApiError(400, `${name} must be a whole number from ${String(min)} to ${String(max)}`);
  }

  return parsed;
}

import type { DatabaseSync } from "node:sqlite";
import {
  createEntry,
  deleteEntry,
  findEntry,
  isEntryInUse,
  renameEntry,
  type CatalogEntry,
  type CatalogKind,
} from "../db/catalog.js";
import { isUniqueViolation } from "../db/sql.js";
import { ApiError } from "../errors.js";

export { listEntries } from "../db/catalog.js";

const SINGULAR: Record<CatalogKind, string> = { categories: "category", skills: "skill" };

function existing(db: DatabaseSync, kind: CatalogKind, id: number): CatalogEntry {
  const entry = findEntry(db, kind, id);

  if (!entry) {
    throw new ApiError(404, "Not found");
  }

  return entry;
}

function unique<T>(kind: CatalogKind, work: () => T): T {
  try {
    return work();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, `A ${SINGULAR[kind]} with this name already exists`);
    }

    throw error;
  }
}

export function addEntry(db: DatabaseSync, kind: CatalogKind, name: string): CatalogEntry {
  return unique(kind, () => createEntry(db, kind, name));
}

export function changeEntry(db: DatabaseSync, kind: CatalogKind, id: number, name: string): CatalogEntry {
  existing(db, kind, id);
  unique(kind, () => {
    renameEntry(db, kind, id, name);
  });
  return { id, name };
}

export function removeEntry(db: DatabaseSync, kind: CatalogKind, id: number): void {
  existing(db, kind, id);

  if (isEntryInUse(db, kind, id)) {
    throw new ApiError(409, `This ${SINGULAR[kind]} is in use and cannot be deleted`);
  }

  deleteEntry(db, kind, id);
}

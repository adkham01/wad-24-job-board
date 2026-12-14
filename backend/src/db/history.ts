/** Internal notes and the audit log of applications. Candidates never see either. */
import type { DatabaseSync } from "node:sqlite";
import type { Stage } from "./applications.js";

export type AuditAction = "applied" | "stage_changed" | "note_added" | "withdrawn";

export interface Note {
  id: number;
  text: string;
  author: string;
  createdAt: string;
}

export interface AuditEvent {
  id: number;
  action: AuditAction;
  actor: string;
  fromStage: Stage | null;
  toStage: Stage | null;
  createdAt: string;
}

export function addNote(db: DatabaseSync, applicationId: number, authorId: number, text: string): void {
  db.prepare("INSERT INTO notes (application_id, author_id, text) VALUES (?, ?, ?)").run(applicationId, authorId, text);
}

export function addAuditEvent(
  db: DatabaseSync,
  applicationId: number,
  actorId: number,
  action: AuditAction,
  stages: { from?: Stage; to?: Stage } = {},
): void {
  db.prepare(
    "INSERT INTO audit_events (application_id, actor_id, action, from_stage, to_stage) VALUES (?, ?, ?, ?, ?)",
  ).run(applicationId, actorId, action, stages.from ?? null, stages.to ?? null);
}

export function listNotes(db: DatabaseSync, applicationId: number): Note[] {
  return db
    .prepare(
      `SELECT n.id, n.text, u.name AS author, n.created_at AS createdAt
       FROM notes n JOIN users u ON u.id = n.author_id
       WHERE n.application_id = ? ORDER BY n.id`,
    )
    .all(applicationId) as unknown as Note[];
}

export function listAuditEvents(db: DatabaseSync, applicationId: number): AuditEvent[] {
  return db
    .prepare(
      `SELECT e.id, e.action, u.name AS actor, e.from_stage AS fromStage, e.to_stage AS toStage,
              e.created_at AS createdAt
       FROM audit_events e JOIN users u ON u.id = e.actor_id
       WHERE e.application_id = ? ORDER BY e.id`,
    )
    .all(applicationId) as unknown as AuditEvent[];
}

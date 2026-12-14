import type { DatabaseSync } from "node:sqlite";
import type { JobStatus } from "./jobs.js";
import { NOW } from "./sql.js";

export const STAGES = ["new", "screening", "interview", "offer", "hired", "rejected"] as const;
export type Stage = (typeof STAGES)[number];

export interface Application {
  id: number;
  jobId: number;
  candidateId: number;
  coverLetter: string;
  stage: Stage;
  /** Set when the candidate takes the application back. */
  withdrawnAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A candidate's application with the job it is for. Notes are deliberately absent. */
export interface CandidateApplication extends Application {
  job: { title: string; company: string; status: JobStatus; deadline: string };
}

/** An application to a job with the candidate who sent it. */
export interface JobApplication extends Application {
  candidate: { name: string; email: string };
}

export interface NewApplication {
  jobId: number;
  candidateId: number;
  coverLetter?: string;
}

interface ApplicationRow {
  id: number;
  job_id: number;
  candidate_id: number;
  cover_letter: string;
  stage: Stage;
  withdrawn_at: string | null;
  created_at: string;
  updated_at: string;
}

interface CandidateApplicationRow extends ApplicationRow {
  job_title: string;
  job_company: string;
  job_status: JobStatus;
  job_deadline: string;
}

interface JobApplicationRow extends ApplicationRow {
  candidate_name: string;
  candidate_email: string;
}

const COLUMNS = "id, job_id, candidate_id, cover_letter, stage, withdrawn_at, created_at, updated_at";
const PREFIXED_COLUMNS = COLUMNS.split(", ")
  .map((column) => `a.${column}`)
  .join(", ");

function toApplication(row: ApplicationRow): Application {
  return {
    id: row.id,
    jobId: row.job_id,
    candidateId: row.candidate_id,
    coverLetter: row.cover_letter,
    stage: row.stage,
    withdrawnAt: row.withdrawn_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Throws a UNIQUE constraint error, see `isUniqueViolation`, if the candidate already applied. */
export function createApplication(db: DatabaseSync, application: NewApplication): Application {
  const row = db
    .prepare(
      `INSERT INTO applications (job_id, candidate_id, cover_letter)
       VALUES (:jobId, :candidateId, :coverLetter)
       RETURNING ${COLUMNS}`,
    )
    .get({
      jobId: application.jobId,
      candidateId: application.candidateId,
      coverLetter: application.coverLetter ?? "",
    }) as ApplicationRow | undefined;

  if (!row) {
    throw new Error("Inserting an application returned no row");
  }

  return toApplication(row);
}

export function findApplicationById(db: DatabaseSync, id: number): Application | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM applications WHERE id = ?`).get(id) as ApplicationRow | undefined;
  return row && toApplication(row);
}

/** A candidate's applications, newest first. */
export function listApplicationsByCandidate(db: DatabaseSync, candidateId: number): CandidateApplication[] {
  const rows = db
    .prepare(
      `SELECT ${PREFIXED_COLUMNS}, j.title AS job_title, j.company AS job_company, j.status AS job_status,
              j.deadline AS job_deadline
       FROM applications a JOIN jobs j ON j.id = a.job_id
       WHERE a.candidate_id = ?
       ORDER BY a.created_at DESC, a.id DESC`,
    )
    .all(candidateId) as unknown as CandidateApplicationRow[];

  return rows.map((row) => ({
    ...toApplication(row),
    job: { title: row.job_title, company: row.job_company, status: row.job_status, deadline: row.job_deadline },
  }));
}

/** The applications to one job, oldest first, so recruiters review them in arrival order. */
export function listApplicationsByJob(db: DatabaseSync, jobId: number): JobApplication[] {
  const rows = db
    .prepare(
      `SELECT ${PREFIXED_COLUMNS}, u.name AS candidate_name, u.email AS candidate_email
       FROM applications a JOIN users u ON u.id = a.candidate_id
       WHERE a.job_id = ?
       ORDER BY a.created_at, a.id`,
    )
    .all(jobId) as unknown as JobApplicationRow[];

  return rows.map((row) => ({
    ...toApplication(row),
    candidate: { name: row.candidate_name, email: row.candidate_email },
  }));
}

/**
 * Sets an application's stage. Which transitions are allowed is a business rule
 * of the services. Returns the updated application, or undefined if it does not exist.
 */
export function updateApplicationStage(db: DatabaseSync, id: number, stage: Stage): Application | undefined {
  const row = db
    .prepare(`UPDATE applications SET stage = ?, updated_at = ${NOW} WHERE id = ? RETURNING ${COLUMNS}`)
    .get(stage, id) as ApplicationRow | undefined;

  return row && toApplication(row);
}

export function markWithdrawn(db: DatabaseSync, id: number): Application | undefined {
  const row = db
    .prepare(
      `UPDATE applications SET withdrawn_at = ${NOW}, updated_at = ${NOW} WHERE id = ? RETURNING ${COLUMNS}`,
    )
    .get(id) as ApplicationRow | undefined;

  return row && toApplication(row);
}

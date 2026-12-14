import type { DatabaseSync } from "node:sqlite";
import {
  createApplication,
  findApplicationById,
  listApplicationsByJob,
  markWithdrawn,
  updateApplicationStage,
  type Application,
  type JobApplication,
  type Stage,
} from "../db/applications.js";
import { listUserSkills } from "../db/catalog.js";
import { addAuditEvent, addNote, listAuditEvents, listNotes, type AuditEvent, type Note } from "../db/history.js";
import { findJobById, type Job } from "../db/jobs.js";
import { isUniqueViolation } from "../db/sql.js";
import { transaction } from "../db/transaction.js";
import type { User } from "../db/users.js";
import { ApiError } from "../errors.js";
import { checkStageTransition, isFinalStage, today } from "./rules.js";

export { listApplicationsByCandidate } from "../db/applications.js";

/** The share of the job's required skills the candidate has. */
export interface SkillMatch {
  matched: number;
  required: number;
  /** Null when the job requires no skills. */
  percent: number | null;
}

export type Applicant = JobApplication & { skillMatch: SkillMatch };

export interface ApplicationDetail {
  application: Application;
  notes: Note[];
  history: AuditEvent[];
}

/** The job if it accepts applications. */
export function openJob(db: DatabaseSync, jobId: number): Job {
  const job = findJobById(db, jobId);

  if (job?.status !== "published") {
    throw new ApiError(404, "Job not found");
  }

  if (job.deadline < today()) {
    throw new ApiError(409, "The deadline for this job has passed");
  }

  return job;
}

export function apply(db: DatabaseSync, jobId: number, candidateId: number, coverLetter: string): Application {
  try {
    return transaction(db, () => {
      const application = createApplication(db, { jobId, candidateId, coverLetter });
      addAuditEvent(db, application.id, candidateId, "applied", { to: application.stage });
      return application;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, "You have already applied to this job");
    }

    throw error;
  }
}

export function withdraw(db: DatabaseSync, applicationId: number, candidateId: number): Application | undefined {
  const application = findApplicationById(db, applicationId);

  if (application?.candidateId !== candidateId) {
    throw new ApiError(404, "Application not found");
  }

  if (application.withdrawnAt) {
    throw new ApiError(409, "This application is already withdrawn");
  }

  if (isFinalStage(application.stage)) {
    throw new ApiError(409, "A decided application cannot be withdrawn");
  }

  return transaction(db, () => {
    addAuditEvent(db, application.id, candidateId, "withdrawn", { from: application.stage });
    return markWithdrawn(db, application.id);
  });
}

/** The application if it is for a job this user manages. */
export function receivedApplication(db: DatabaseSync, applicationId: number, user: User): Application {
  const application = findApplicationById(db, applicationId);
  const job = application && findJobById(db, application.jobId);

  if (!application || (user.role !== "admin" && job?.recruiterId !== user.id)) {
    throw new ApiError(404, "Application not found");
  }

  return application;
}

export function moveApplication(
  db: DatabaseSync,
  application: Application,
  stage: Stage,
  actorId: number,
): Application | undefined {
  if (application.withdrawnAt) {
    throw new ApiError(409, "The candidate has withdrawn this application");
  }

  checkStageTransition(application.stage, stage);

  return transaction(db, () => {
    addAuditEvent(db, application.id, actorId, "stage_changed", { from: application.stage, to: stage });
    return updateApplicationStage(db, application.id, stage);
  });
}

export function detail(db: DatabaseSync, application: Application): ApplicationDetail {
  return { application, notes: listNotes(db, application.id), history: listAuditEvents(db, application.id) };
}

export function writeNote(db: DatabaseSync, application: Application, authorId: number, text: string): void {
  transaction(db, () => {
    addNote(db, application.id, authorId, text);
    addAuditEvent(db, application.id, authorId, "note_added");
  });
}

export function applicantsOf(db: DatabaseSync, job: Job): Applicant[] {
  const required = job.skills.map((skill) => skill.id);

  return listApplicationsByJob(db, job.id).map((application) => {
    const has = new Set(listUserSkills(db, application.candidateId).map((skill) => skill.id));
    const matched = required.filter((id) => has.has(id)).length;
    const percent = required.length === 0 ? null : Math.round((matched / required.length) * 100);

    return { ...application, skillMatch: { matched, required: required.length, percent } };
  });
}

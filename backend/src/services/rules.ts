import type { Stage } from "../db/applications.js";
import type { JobStatus } from "../db/jobs.js";
import { ApiError } from "../errors.js";

/** A job only moves forward: draft, published, closed. */
const JOB_TRANSITIONS: Record<JobStatus, readonly JobStatus[]> = {
  draft: ["published"],
  published: ["closed"],
  closed: [],
};

/** `hired` and `rejected` are final. */
const STAGE_TRANSITIONS: Record<Stage, readonly Stage[]> = {
  new: ["screening", "rejected"],
  screening: ["interview", "rejected"],
  interview: ["offer", "rejected"],
  offer: ["hired", "rejected"],
  hired: [],
  rejected: [],
};

export function isFinalStage(stage: Stage): boolean {
  return STAGE_TRANSITIONS[stage].length === 0;
}

export function checkJobTransition(from: JobStatus, to: JobStatus): void {
  if (from !== to && !JOB_TRANSITIONS[from].includes(to)) {
    throw new ApiError(409, `Cannot change status from ${from} to ${to}`);
  }
}

export function checkStageTransition(from: Stage, to: Stage): void {
  if (!STAGE_TRANSITIONS[from].includes(to)) {
    throw new ApiError(409, `Cannot move an application from ${from} to ${to}`);
  }
}

/** Today in UTC, as YYYY-MM-DD. A deadline includes its whole day. */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

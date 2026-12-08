import type { ApplicationStatus } from "../db/applications.js";
import type { JobStatus } from "../db/jobs.js";
import { ApiError } from "./errors.js";

/** A published posting can be closed and reopened, but never returns to draft. */
const JOB_TRANSITIONS: Record<JobStatus, readonly JobStatus[]> = {
  draft: ["published"],
  published: ["closed"],
  closed: ["published"],
};

/** `rejected` and `accepted` are final. */
const APPLICATION_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  submitted: ["in_review", "rejected"],
  in_review: ["interview", "rejected"],
  interview: ["accepted", "rejected"],
  rejected: [],
  accepted: [],
};

function check<T extends string>(transitions: Record<T, readonly T[]>, from: T, to: T): void {
  if (!transitions[from].includes(to)) {
    throw new ApiError(409, `Cannot change status from ${from} to ${to}`);
  }
}

export function checkJobTransition(from: JobStatus, to: JobStatus): void {
  if (from !== to) {
    check(JOB_TRANSITIONS, from, to);
  }
}

export function checkApplicationTransition(from: ApplicationStatus, to: ApplicationStatus): void {
  check(APPLICATION_TRANSITIONS, from, to);
}

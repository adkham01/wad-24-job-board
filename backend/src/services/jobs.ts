import type { DatabaseSync } from "node:sqlite";
import { findEntry } from "../db/catalog.js";
import {
  countJobApplications,
  countJobs,
  createJob,
  deleteJob,
  findJobById,
  listJobs,
  replaceJobSkills,
  updateJob,
  type Job,
  type JobChanges,
  type JobFilters,
  type JobSort,
  type NewJob,
} from "../db/jobs.js";
import { transaction } from "../db/transaction.js";
import type { User } from "../db/users.js";
import { ApiError } from "../errors.js";
import { checkJobTransition, today } from "./rules.js";

export interface JobPage {
  jobs: Job[];
  total: number;
  page: number;
  pageSize: number;
}

/** Owners manage their own jobs; administrators manage every job. */
function manages(user: User | undefined, job: Job): boolean {
  return user !== undefined && (user.role === "admin" || user.id === job.recruiterId);
}

export function isOpen(job: Job): boolean {
  return job.status === "published" && job.deadline >= today();
}

/** Published jobs that still accept applications. */
export function publishedJobs(
  db: DatabaseSync,
  filters: JobFilters,
  { page, pageSize, sort }: { page: number; pageSize: number; sort: JobSort },
): JobPage {
  const open: JobFilters = { ...filters, status: "published", openOn: today() };

  return {
    jobs: listJobs(db, open, { sort, limit: pageSize, offset: (page - 1) * pageSize }),
    total: countJobs(db, open),
    page,
    pageSize,
  };
}

export function managedJobs(db: DatabaseSync, user: User, filters: JobFilters): Job[] {
  return listJobs(db, user.role === "admin" ? filters : { ...filters, recruiterId: user.id });
}

/** Drafts, closed jobs, and expired jobs are visible only to those who manage them. */
export function visibleJob(db: DatabaseSync, jobId: number, viewer: () => User | undefined): Job {
  const job = findJobById(db, jobId);

  if (!job || (!isOpen(job) && !manages(viewer(), job))) {
    throw new ApiError(404, "Job not found");
  }

  return job;
}

/** The job if this user may manage it. Other recruiters' jobs are reported as missing. */
export function managedJob(db: DatabaseSync, jobId: number, user: User): Job {
  const job = findJobById(db, jobId);

  if (!job || !manages(user, job)) {
    throw new ApiError(404, "Job not found");
  }

  return job;
}

function check(db: DatabaseSync, job: NewJob, skillIds: readonly number[] | undefined): void {
  if (typeof job.salaryMin === "number" && typeof job.salaryMax === "number" && job.salaryMin > job.salaryMax) {
    throw new ApiError(400, "salaryMin must not be greater than salaryMax");
  }

  if (!findEntry(db, "categories", job.categoryId)) {
    throw new ApiError(400, "Unknown category");
  }

  if (skillIds?.some((skillId) => !findEntry(db, "skills", skillId))) {
    throw new ApiError(400, "Unknown skill");
  }
}

export function addJob(db: DatabaseSync, job: NewJob, skillIds: readonly number[]): Job | undefined {
  if (job.status === "closed") {
    throw new ApiError(400, "A new job must be draft or published");
  }

  if (job.deadline < today()) {
    throw new ApiError(400, "deadline must not be in the past");
  }

  return transaction(db, () => {
    check(db, job, skillIds);
    const { id } = createJob(db, job);
    replaceJobSkills(db, id, skillIds);
    return findJobById(db, id);
  });
}

export function changeJob(
  db: DatabaseSync,
  job: Job,
  changes: JobChanges,
  skillIds: readonly number[] | undefined,
): Job | undefined {
  const next = {
    ...job,
    // Unset changes must not overwrite the current values.
    ...(Object.fromEntries(Object.entries(changes as Record<string, unknown>).filter(([, value]) => value !== undefined)) as JobChanges),
  };

  checkJobTransition(job.status, next.status);

  if (next.deadline !== job.deadline && next.deadline < today()) {
    throw new ApiError(400, "deadline must not be in the past");
  }

  if (job.status === "draft" && next.status === "published" && next.deadline < today()) {
    throw new ApiError(409, "Set a deadline that has not passed before publishing");
  }

  return transaction(db, () => {
    check(db, next, skillIds);

    if (skillIds) {
      replaceJobSkills(db, job.id, skillIds);
    }

    return updateJob(db, job.id, changes);
  });
}

export function removeJob(db: DatabaseSync, job: Job): void {
  if (countJobApplications(db, job.id) > 0) {
    throw new ApiError(409, "This job has applications; close it instead");
  }

  deleteJob(db, job.id);
}

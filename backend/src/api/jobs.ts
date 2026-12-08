import type { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import {
  createJob,
  deleteJob,
  EMPLOYMENT_TYPES,
  findJobById,
  type Job,
  type JobChanges,
  type JobFilters,
  JOB_STATUSES,
  listJobs,
  updateJob,
  WORKPLACES,
} from "../db/jobs.js";
import { type Authenticate, requireRole } from "./auth.js";
import { ApiError } from "./errors.js";
import { checkJobTransition } from "./rules.js";
import { fields, id, oneOf, optional, salary, text } from "./validation.js";

const JOB_FIELDS = [
  "title",
  "company",
  "location",
  "workplace",
  "employmentType",
  "description",
  "salaryMin",
  "salaryMax",
  "status",
] as const;

const FILTER_FIELDS = ["search", "location", "workplace", "employmentType"] as const;

function parseChanges(body: unknown): JobChanges {
  const input = fields(body, JOB_FIELDS);
  const changes: JobChanges = {
    title: optional(input.title, (value) => text(value, "title", 150)),
    company: optional(input.company, (value) => text(value, "company", 150)),
    location: optional(input.location, (value) => text(value, "location", 150)),
    workplace: optional(input.workplace, (value) => oneOf(value, "workplace", WORKPLACES)),
    employmentType: optional(input.employmentType, (value) => oneOf(value, "employmentType", EMPLOYMENT_TYPES)),
    description: optional(input.description, (value) => text(value, "description", 10_000)),
    salaryMin: optional(input.salaryMin, (value) => salary(value, "salaryMin")),
    salaryMax: optional(input.salaryMax, (value) => salary(value, "salaryMax")),
    status: optional(input.status, (value) => oneOf(value, "status", JOB_STATUSES)),
  };

  return changes;
}

function checkSalaryRange(min: number | null | undefined, max: number | null | undefined): void {
  if (typeof min === "number" && typeof max === "number" && min > max) {
    throw new ApiError(400, "salaryMin must not be greater than salaryMax");
  }
}

/** An empty query value means the filter is unset. */
function parseFilters(query: unknown, extra: readonly string[] = []): JobFilters {
  const input = fields({ ...(query as object) }, [...FILTER_FIELDS, ...extra]);
  const given = <T>(value: unknown, parse: (value: unknown) => T): T | undefined =>
    value === "" ? undefined : optional(value, parse);

  return {
    search: given(input.search, (value) => text(value, "search", 150)),
    location: given(input.location, (value) => text(value, "location", 150)),
    workplace: given(input.workplace, (value) => oneOf(value, "workplace", WORKPLACES)),
    employmentType: given(input.employmentType, (value) => oneOf(value, "employmentType", EMPLOYMENT_TYPES)),
    status: given(input.status, (value) => oneOf(value, "status", JOB_STATUSES)),
  };
}

/** The job if this recruiter owns it. Other recruiters' jobs are reported as missing. */
export function ownedJob(db: DatabaseSync, jobId: number, recruiterId: number): Job {
  const job = findJobById(db, jobId);

  if (job?.recruiterId !== recruiterId) {
    throw new ApiError(404, "Job not found");
  }

  return job;
}

export function jobRoutes(db: DatabaseSync, authenticate: Authenticate): Router {
  const router = Router();

  router.get("/jobs", (request, response) => {
    response.json({ jobs: listJobs(db, { ...parseFilters(request.query), status: "published" }) });
  });

  router.get("/recruiter/jobs", (request, response) => {
    const user = requireRole(authenticate, request, "recruiter");
    const filters = parseFilters(request.query, ["status"]);

    response.json({ jobs: listJobs(db, { ...filters, recruiterId: user.id }) });
  });

  router.get("/jobs/:id", (request, response) => {
    const job = findJobById(db, id(request.params.id));

    // Drafts and closed jobs are visible only to their owner.
    if (!job || (job.status !== "published" && authenticate(request)?.id !== job.recruiterId)) {
      throw new ApiError(404, "Job not found");
    }

    response.json({ job });
  });

  router.post("/jobs", (request, response) => {
    const user = requireRole(authenticate, request, "recruiter");
    const input = parseChanges(request.body);

    if (input.status === "closed") {
      throw new ApiError(400, "A new job must be draft or published");
    }

    checkSalaryRange(input.salaryMin, input.salaryMax);

    const job = createJob(db, {
      ...input,
      recruiterId: user.id,
      // Parsing again without `optional` rejects missing required fields.
      title: text(input.title, "title", 150),
      company: text(input.company, "company", 150),
      location: text(input.location, "location", 150),
      workplace: oneOf(input.workplace, "workplace", WORKPLACES),
      employmentType: oneOf(input.employmentType, "employmentType", EMPLOYMENT_TYPES),
      description: text(input.description, "description", 10_000),
    });

    response.status(201).location(`/api/jobs/${String(job.id)}`).json({ job });
  });

  router.patch("/jobs/:id", (request, response) => {
    const user = requireRole(authenticate, request, "recruiter");
    const job = ownedJob(db, id(request.params.id), user.id);
    const changes = parseChanges(request.body);

    if (changes.status !== undefined) {
      checkJobTransition(job.status, changes.status);
    }

    checkSalaryRange(
      changes.salaryMin === undefined ? job.salaryMin : changes.salaryMin,
      changes.salaryMax === undefined ? job.salaryMax : changes.salaryMax,
    );

    response.json({ job: updateJob(db, job.id, changes) });
  });

  router.delete("/jobs/:id", (request, response) => {
    const user = requireRole(authenticate, request, "recruiter");
    const job = ownedJob(db, id(request.params.id), user.id);

    // Deleting cascades to applications, so only never-published jobs can go.
    if (job.status !== "draft") {
      throw new ApiError(409, "Only draft jobs can be deleted; close this job instead");
    }

    deleteJob(db, job.id);
    response.status(204).end();
  });

  return router;
}

import type { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import {
  EMPLOYMENT_TYPES,
  type JobChanges,
  type JobFilters,
  JOB_SORTS,
  JOB_STATUSES,
  WORKPLACES,
} from "../db/jobs.js";
import { addJob, changeJob, managedJob, managedJobs, publishedJobs, removeJob, visibleJob } from "../services/jobs.js";
import { type Authenticate, requireRole } from "./auth.js";
import {
  day,
  fields,
  type Fields,
  id,
  idList,
  oneOf,
  optional,
  queryNumber,
  reference,
  salary,
  text,
} from "./validation.js";

const JOB_FIELDS = [
  "title",
  "company",
  "location",
  "workplace",
  "employmentType",
  "description",
  "salaryMin",
  "salaryMax",
  "categoryId",
  "deadline",
  "skillIds",
  "status",
] as const;

const FILTER_FIELDS = ["search", "location", "category", "salary", "workplace", "employmentType"] as const;
const PAGE_FIELDS = ["sort", "page", "pageSize"] as const;

function parseJob(body: unknown): { changes: JobChanges; skillIds: number[] | undefined } {
  const input = fields(body, JOB_FIELDS);

  return {
    changes: {
      title: optional(input.title, (value) => text(value, "title", 150)),
      company: optional(input.company, (value) => text(value, "company", 150)),
      location: optional(input.location, (value) => text(value, "location", 150)),
      workplace: optional(input.workplace, (value) => oneOf(value, "workplace", WORKPLACES)),
      employmentType: optional(input.employmentType, (value) => oneOf(value, "employmentType", EMPLOYMENT_TYPES)),
      description: optional(input.description, (value) => text(value, "description", 10_000)),
      salaryMin: optional(input.salaryMin, (value) => salary(value, "salaryMin")),
      salaryMax: optional(input.salaryMax, (value) => salary(value, "salaryMax")),
      categoryId: optional(input.categoryId, (value) => reference(value, "categoryId")),
      deadline: optional(input.deadline, (value) => day(value, "deadline")),
      status: optional(input.status, (value) => oneOf(value, "status", JOB_STATUSES)),
    },
    skillIds: optional(input.skillIds, (value) => idList(value, "skillIds", 30)),
  };
}

/** An empty query value means the filter is unset. */
function given<T>(value: unknown, parse: (value: unknown) => T): T | undefined {
  return value === "" ? undefined : optional(value, parse);
}

function query(value: unknown, allowed: readonly string[]): Fields {
  return fields({ ...(value as object) }, allowed);
}

function parseFilters(input: Fields): JobFilters {
  return {
    search: given(input.search, (value) => text(value, "search", 150)),
    location: given(input.location, (value) => text(value, "location", 150)),
    categoryId: given(input.category, (value) => queryNumber(value, "category", 1, Number.MAX_SAFE_INTEGER)),
    salary: given(input.salary, (value) => queryNumber(value, "salary", 0, Number.MAX_SAFE_INTEGER)),
    workplace: given(input.workplace, (value) => oneOf(value, "workplace", WORKPLACES)),
    employmentType: given(input.employmentType, (value) => oneOf(value, "employmentType", EMPLOYMENT_TYPES)),
    status: given(input.status, (value) => oneOf(value, "status", JOB_STATUSES)),
  };
}

export function jobRoutes(db: DatabaseSync, authenticate: Authenticate): Router {
  const router = Router();
  const manager = (request: Parameters<Authenticate>[0]) => requireRole(authenticate, request, "recruiter", "admin");

  router.get("/jobs", (request, response) => {
    const input = query(request.query, [...FILTER_FIELDS, ...PAGE_FIELDS]);
    const paging = {
      sort: given(input.sort, (value) => oneOf(value, "sort", JOB_SORTS)) ?? "newest",
      page: given(input.page, (value) => queryNumber(value, "page", 1, 100_000)) ?? 1,
      pageSize: given(input.pageSize, (value) => queryNumber(value, "pageSize", 1, 50)) ?? 10,
    };

    response.json(publishedJobs(db, parseFilters(input), paging));
  });

  router.get("/recruiter/jobs", (request, response) => {
    const user = manager(request);
    const filters = parseFilters(query(request.query, [...FILTER_FIELDS, "status"]));

    response.json({ jobs: managedJobs(db, user, filters) });
  });

  router.get("/jobs/:id", (request, response) => {
    response.json({ job: visibleJob(db, id(request.params.id), () => authenticate(request)) });
  });

  router.post("/jobs", (request, response) => {
    const user = manager(request);
    const { changes, skillIds } = parseJob(request.body);
    const input = fields(request.body, JOB_FIELDS);

    const job = addJob(
      db,
      {
        ...changes,
        recruiterId: user.id,
        // Parsing again without `optional` rejects missing required fields.
        title: text(input.title, "title", 150),
        company: text(input.company, "company", 150),
        location: text(input.location, "location", 150),
        workplace: oneOf(input.workplace, "workplace", WORKPLACES),
        employmentType: oneOf(input.employmentType, "employmentType", EMPLOYMENT_TYPES),
        description: text(input.description, "description", 10_000),
        categoryId: reference(input.categoryId, "categoryId"),
        deadline: day(input.deadline, "deadline"),
      },
      skillIds ?? [],
    );

    response.status(201).location(`/api/jobs/${String(job?.id)}`).json({ job });
  });

  router.patch("/jobs/:id", (request, response) => {
    const job = managedJob(db, id(request.params.id), manager(request));
    const { changes, skillIds } = parseJob(request.body);

    response.json({ job: changeJob(db, job, changes, skillIds) });
  });

  router.delete("/jobs/:id", (request, response) => {
    const user = manager(request);

    removeJob(db, managedJob(db, id(request.params.id), user));
    response.status(204).end();
  });

  return router;
}

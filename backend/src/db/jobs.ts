import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { containsPattern, NOW } from "./sql.js";

export const JOB_STATUSES = ["draft", "published", "closed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const WORKPLACES = ["on_site", "hybrid", "remote"] as const;
export type Workplace = (typeof WORKPLACES)[number];

export const EMPLOYMENT_TYPES = ["full_time", "part_time", "contract", "internship"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export interface Job {
  id: number;
  recruiterId: number;
  title: string;
  company: string;
  location: string;
  workplace: Workplace;
  employmentType: EmploymentType;
  description: string;
  /** Yearly salary in whole currency units, or null when not disclosed. */
  salaryMin: number | null;
  salaryMax: number | null;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
}

export interface NewJob {
  recruiterId: number;
  title: string;
  company: string;
  location: string;
  workplace: Workplace;
  employmentType: EmploymentType;
  description: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  /** Defaults to `draft`. */
  status?: JobStatus;
}

/** Fields a recruiter can change; the owner cannot. */
export type JobChanges = Partial<Omit<NewJob, "recruiterId">>;

export interface JobFilters {
  status?: JobStatus;
  recruiterId?: number;
  /** Matches the title, company, or description, ignoring case. */
  search?: string;
  /** Matches part of the location, ignoring case. */
  location?: string;
  workplace?: Workplace;
  employmentType?: EmploymentType;
}

interface JobRow {
  id: number;
  recruiter_id: number;
  title: string;
  company: string;
  location: string;
  workplace: Workplace;
  employment_type: EmploymentType;
  description: string;
  salary_min: number | null;
  salary_max: number | null;
  status: JobStatus;
  created_at: string;
  updated_at: string;
}

const COLUMNS = `id, recruiter_id, title, company, location, workplace, employment_type, description,
  salary_min, salary_max, status, created_at, updated_at`;

/** Maps each changeable field to its column. Only these names are ever put into SQL. */
const CHANGEABLE_COLUMNS = {
  title: "title",
  company: "company",
  location: "location",
  workplace: "workplace",
  employmentType: "employment_type",
  description: "description",
  salaryMin: "salary_min",
  salaryMax: "salary_max",
  status: "status",
} as const satisfies Record<keyof JobChanges, string>;

function toJob(row: JobRow): Job {
  return {
    id: row.id,
    recruiterId: row.recruiter_id,
    title: row.title,
    company: row.company,
    location: row.location,
    workplace: row.workplace,
    employmentType: row.employment_type,
    description: row.description,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createJob(db: DatabaseSync, job: NewJob): Job {
  const row = db
    .prepare(
      `INSERT INTO jobs (recruiter_id, title, company, location, workplace, employment_type, description,
                         salary_min, salary_max, status)
       VALUES (:recruiterId, :title, :company, :location, :workplace, :employmentType, :description,
               :salaryMin, :salaryMax, :status)
       RETURNING ${COLUMNS}`,
    )
    .get({
      recruiterId: job.recruiterId,
      title: job.title,
      company: job.company,
      location: job.location,
      workplace: job.workplace,
      employmentType: job.employmentType,
      description: job.description,
      salaryMin: job.salaryMin ?? null,
      salaryMax: job.salaryMax ?? null,
      status: job.status ?? "draft",
    }) as JobRow | undefined;

  if (!row) {
    throw new Error("Inserting a job returned no row");
  }

  return toJob(row);
}

export function findJobById(db: DatabaseSync, id: number): Job | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM jobs WHERE id = ?`).get(id) as JobRow | undefined;
  return row && toJob(row);
}

/** Lists matching jobs, newest first. Unset filters match every job. */
export function listJobs(db: DatabaseSync, filters: JobFilters = {}): Job[] {
  const search = filters.search?.trim();
  const location = filters.location?.trim();

  const rows = db
    .prepare(
      `SELECT ${COLUMNS} FROM jobs
       WHERE (:status IS NULL OR status = :status)
         AND (:recruiterId IS NULL OR recruiter_id = :recruiterId)
         AND (:workplace IS NULL OR workplace = :workplace)
         AND (:employmentType IS NULL OR employment_type = :employmentType)
         AND (:location IS NULL OR location LIKE :location ESCAPE '\\')
         AND (:search IS NULL
              OR title LIKE :search ESCAPE '\\'
              OR company LIKE :search ESCAPE '\\'
              OR description LIKE :search ESCAPE '\\')
       ORDER BY created_at DESC, id DESC`,
    )
    .all({
      status: filters.status ?? null,
      recruiterId: filters.recruiterId ?? null,
      workplace: filters.workplace ?? null,
      employmentType: filters.employmentType ?? null,
      location: location ? containsPattern(location) : null,
      search: search ? containsPattern(search) : null,
    }) as unknown as JobRow[];

  return rows.map(toJob);
}

/** Applies the given changes. Returns the updated job, or undefined if it does not exist. */
export function updateJob(db: DatabaseSync, id: number, changes: JobChanges): Job | undefined {
  const assignments: string[] = [];
  const values: Record<string, SQLInputValue> = { id };

  for (const [field, column] of Object.entries(CHANGEABLE_COLUMNS)) {
    const value = changes[field as keyof JobChanges];

    if (value !== undefined) {
      assignments.push(`${column} = :${field}`);
      values[field] = value;
    }
  }

  if (assignments.length === 0) {
    return findJobById(db, id);
  }

  const row = db
    .prepare(`UPDATE jobs SET ${assignments.join(", ")}, updated_at = ${NOW} WHERE id = :id RETURNING ${COLUMNS}`)
    .get(values) as JobRow | undefined;

  return row && toJob(row);
}

/** Deletes a job and, through the foreign key, its applications. Returns whether it existed. */
export function deleteJob(db: DatabaseSync, id: number): boolean {
  return db.prepare("DELETE FROM jobs WHERE id = ?").run(id).changes > 0;
}

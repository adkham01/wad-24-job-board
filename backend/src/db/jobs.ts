import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { CatalogEntry } from "./catalog.js";
import { containsPattern, NOW } from "./sql.js";

export const JOB_STATUSES = ["draft", "published", "closed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const WORKPLACES = ["on_site", "hybrid", "remote"] as const;
export type Workplace = (typeof WORKPLACES)[number];

export const EMPLOYMENT_TYPES = ["full_time", "part_time", "contract", "internship"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const JOB_SORTS = ["newest", "deadline", "salary"] as const;
export type JobSort = (typeof JOB_SORTS)[number];

export interface Job {
  id: number;
  recruiterId: number;
  categoryId: number;
  /** The category's name. */
  category: string;
  title: string;
  company: string;
  location: string;
  workplace: Workplace;
  employmentType: EmploymentType;
  description: string;
  /** Yearly salary in whole currency units, or null when not disclosed. */
  salaryMin: number | null;
  salaryMax: number | null;
  /** The last day applications are accepted, as YYYY-MM-DD in UTC. */
  deadline: string;
  status: JobStatus;
  /** Skills the job requires. */
  skills: CatalogEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface NewJob {
  recruiterId: number;
  categoryId: number;
  title: string;
  company: string;
  location: string;
  workplace: Workplace;
  employmentType: EmploymentType;
  description: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  deadline: string;
  /** Defaults to `draft`. */
  status?: JobStatus;
}

/** Fields that can be changed; the owner cannot. */
export type JobChanges = Partial<Omit<NewJob, "recruiterId">>;

export interface JobFilters {
  status?: JobStatus;
  recruiterId?: number;
  /** Matches the title, company, or description, ignoring case. */
  search?: string;
  /** Matches part of the location, ignoring case. */
  location?: string;
  categoryId?: number;
  /** Jobs that may pay at least this much a year. */
  salary?: number;
  workplace?: Workplace;
  employmentType?: EmploymentType;
  /** Jobs whose deadline is this day or later. */
  openOn?: string;
}

export interface JobPaging {
  sort?: JobSort;
  limit?: number;
  offset?: number;
}

interface JobRow {
  id: number;
  recruiter_id: number;
  category_id: number;
  category: string;
  title: string;
  company: string;
  location: string;
  workplace: Workplace;
  employment_type: EmploymentType;
  description: string;
  salary_min: number | null;
  salary_max: number | null;
  deadline: string;
  status: JobStatus;
  created_at: string;
  updated_at: string;
}

const SELECT = `SELECT j.id, j.recruiter_id, j.category_id, c.name AS category, j.title, j.company, j.location,
  j.workplace, j.employment_type, j.description, j.salary_min, j.salary_max, j.deadline, j.status,
  j.created_at, j.updated_at
  FROM jobs j JOIN categories c ON c.id = j.category_id`;

/** Maps each changeable field to its column. Only these names are ever put into SQL. */
const CHANGEABLE_COLUMNS = {
  categoryId: "category_id",
  title: "title",
  company: "company",
  location: "location",
  workplace: "workplace",
  employmentType: "employment_type",
  description: "description",
  salaryMin: "salary_min",
  salaryMax: "salary_max",
  deadline: "deadline",
  status: "status",
} as const satisfies Record<keyof JobChanges, string>;

/** Every order ends with the id, so pages are stable. */
const ORDER: Record<JobSort, string> = {
  newest: "j.created_at DESC, j.id DESC",
  deadline: "j.deadline, j.id DESC",
  salary: "coalesce(j.salary_max, j.salary_min) DESC NULLS LAST, j.id DESC",
};

const WHERE = `WHERE (:status IS NULL OR j.status = :status)
  AND (:recruiterId IS NULL OR j.recruiter_id = :recruiterId)
  AND (:categoryId IS NULL OR j.category_id = :categoryId)
  AND (:salary IS NULL OR coalesce(j.salary_max, j.salary_min) >= :salary)
  AND (:openOn IS NULL OR j.deadline >= :openOn)
  AND (:workplace IS NULL OR j.workplace = :workplace)
  AND (:employmentType IS NULL OR j.employment_type = :employmentType)
  AND (:location IS NULL OR j.location LIKE :location ESCAPE '\\')
  AND (:search IS NULL
       OR j.title LIKE :search ESCAPE '\\'
       OR j.company LIKE :search ESCAPE '\\'
       OR j.description LIKE :search ESCAPE '\\')`;

function parameters(filters: JobFilters): Record<string, SQLInputValue> {
  const search = filters.search?.trim();
  const location = filters.location?.trim();

  return {
    status: filters.status ?? null,
    recruiterId: filters.recruiterId ?? null,
    categoryId: filters.categoryId ?? null,
    salary: filters.salary ?? null,
    openOn: filters.openOn ?? null,
    workplace: filters.workplace ?? null,
    employmentType: filters.employmentType ?? null,
    location: location ? containsPattern(location) : null,
    search: search ? containsPattern(search) : null,
  };
}

function skillsOfJob(db: DatabaseSync, jobId: number): CatalogEntry[] {
  return db
    .prepare(
      `SELECT s.id, s.name FROM skills s JOIN job_skills js ON js.skill_id = s.id
       WHERE js.job_id = ? ORDER BY s.name COLLATE NOCASE`,
    )
    .all(jobId)
    .map((row) => ({ id: Number(row.id), name: String(row.name) }));
}

function toJob(db: DatabaseSync, row: JobRow): Job {
  return {
    id: row.id,
    recruiterId: row.recruiter_id,
    categoryId: row.category_id,
    category: row.category,
    title: row.title,
    company: row.company,
    location: row.location,
    workplace: row.workplace,
    employmentType: row.employment_type,
    description: row.description,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    deadline: row.deadline,
    status: row.status,
    skills: skillsOfJob(db, row.id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function findJobById(db: DatabaseSync, id: number): Job | undefined {
  const row = db.prepare(`${SELECT} WHERE j.id = ?`).get(id) as JobRow | undefined;
  return row && toJob(db, row);
}

export function createJob(db: DatabaseSync, job: NewJob): Job {
  const result = db
    .prepare(
      `INSERT INTO jobs (recruiter_id, category_id, title, company, location, workplace, employment_type,
                         description, salary_min, salary_max, deadline, status)
       VALUES (:recruiterId, :categoryId, :title, :company, :location, :workplace, :employmentType,
               :description, :salaryMin, :salaryMax, :deadline, :status)`,
    )
    .run({
      recruiterId: job.recruiterId,
      categoryId: job.categoryId,
      title: job.title,
      company: job.company,
      location: job.location,
      workplace: job.workplace,
      employmentType: job.employmentType,
      description: job.description,
      salaryMin: job.salaryMin ?? null,
      salaryMax: job.salaryMax ?? null,
      deadline: job.deadline,
      status: job.status ?? "draft",
    });
  const created = findJobById(db, Number(result.lastInsertRowid));

  if (!created) {
    throw new Error("Inserting a job returned no row");
  }

  return created;
}

/** Lists matching jobs, newest first unless sorted otherwise. Unset filters match every job. */
export function listJobs(db: DatabaseSync, filters: JobFilters = {}, paging: JobPaging = {}): Job[] {
  const rows = db
    .prepare(`${SELECT} ${WHERE} ORDER BY ${ORDER[paging.sort ?? "newest"]} LIMIT :limit OFFSET :offset`)
    .all({ ...parameters(filters), limit: paging.limit ?? -1, offset: paging.offset ?? 0 }) as unknown as JobRow[];

  return rows.map((row) => toJob(db, row));
}

export function countJobs(db: DatabaseSync, filters: JobFilters = {}): number {
  const row = db.prepare(`SELECT count(*) AS total FROM jobs j ${WHERE}`).get(parameters(filters));
  return Number(row?.total ?? 0);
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

  if (assignments.length > 0) {
    db.prepare(`UPDATE jobs SET ${assignments.join(", ")}, updated_at = ${NOW} WHERE id = :id`).run(values);
  }

  return findJobById(db, id);
}

/** Call inside a transaction: the old set is removed before the new one is added. */
export function replaceJobSkills(db: DatabaseSync, jobId: number, skillIds: readonly number[]): void {
  db.prepare("DELETE FROM job_skills WHERE job_id = ?").run(jobId);
  const add = db.prepare("INSERT INTO job_skills (job_id, skill_id) VALUES (?, ?)");

  for (const skillId of new Set(skillIds)) {
    add.run(jobId, skillId);
  }
}

export function countJobApplications(db: DatabaseSync, jobId: number): number {
  const row = db.prepare("SELECT count(*) AS total FROM applications WHERE job_id = ?").get(jobId);
  return Number(row?.total ?? 0);
}

/** Deletes a job and, through the foreign key, its applications. Returns whether it existed. */
export function deleteJob(db: DatabaseSync, id: number): boolean {
  return db.prepare("DELETE FROM jobs WHERE id = ?").run(id).changes > 0;
}

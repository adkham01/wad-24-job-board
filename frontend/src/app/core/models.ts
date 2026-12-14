/** Types of the backend API's JSON. Keep in step with `backend/src/db`. */

export type UserRole = 'candidate' | 'recruiter' | 'admin';
export type JobStatus = 'draft' | 'published' | 'closed';
export type Workplace = 'on_site' | 'hybrid' | 'remote';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'internship';
export type Stage = 'new' | 'screening' | 'interview' | 'offer' | 'hired' | 'rejected';
export type JobSort = 'newest' | 'deadline' | 'salary';

export interface User {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

export interface Job {
  id: number;
  recruiterId: number;
  title: string;
  company: string;
  location: string;
  workplace: Workplace;
  employmentType: EmploymentType;
  description: string;
  salaryMin: number | null;
  salaryMax: number | null;
  categoryId: number;
  category: string;
  /** YYYY-MM-DD; applications are accepted through this day. */
  deadline: string;
  skills: CatalogEntry[];
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
}

/** What a recruiter sends when creating or editing a posting. */
export type JobInput = Pick<
  Job,
  | 'title'
  | 'company'
  | 'location'
  | 'workplace'
  | 'employmentType'
  | 'description'
  | 'salaryMin'
  | 'salaryMax'
  | 'categoryId'
  | 'deadline'
> & { skillIds: number[] };

export interface JobFilters {
  search?: string;
  location?: string;
  workplace?: Workplace | '';
  employmentType?: EmploymentType | '';
  category?: string;
  salary?: string;
  sort?: JobSort | '';
  page?: string;
  status?: JobStatus | '';
}

export interface JobPage {
  jobs: Job[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Application {
  id: number;
  jobId: number;
  candidateId: number;
  coverLetter: string;
  stage: Stage;
  withdrawnAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateApplication extends Application {
  job: { title: string; company: string; status: JobStatus; deadline: string };
}

export interface JobApplication extends Application {
  candidate: { name: string; email: string };
  skillMatch: { matched: number; required: number; percent: number | null };
}

export interface ApplicationDetail {
  notes: { id: number; text: string; author: string; createdAt: string }[];
  history: {
    id: number;
    action: 'applied' | 'stage_changed' | 'note_added' | 'withdrawn';
    actor: string;
    fromStage: Stage | null;
    toStage: Stage | null;
    createdAt: string;
  }[];
}

export interface Registration {
  email: string;
  password: string;
  name: string;
  role: Exclude<UserRole, 'admin'>;
}

export interface NewAccount {
  email: string;
  password: string;
  name: string;
  role: UserRole;
}

export type CatalogKind = 'categories' | 'skills';

export interface CatalogEntry {
  id: number;
  name: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  candidate: 'Candidate',
  recruiter: 'Recruiter',
  admin: 'Administrator',
};

export const WORKPLACE_LABELS: Record<Workplace, string> = {
  on_site: 'On site',
  hybrid: 'Hybrid',
  remote: 'Remote',
};

export const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  internship: 'Internship',
};

export const STAGE_LABELS: Record<Stage, string> = {
  new: 'New',
  screening: 'Screening',
  interview: 'Interview',
  offer: 'Offer',
  hired: 'Hired',
  rejected: 'Rejected',
};

/** The changes the server allows; `hired` and `rejected` are final. */
export const NEXT_STAGES: Record<Stage, Stage[]> = {
  new: ['screening', 'rejected'],
  screening: ['interview', 'rejected'],
  interview: ['offer', 'rejected'],
  offer: ['hired', 'rejected'],
  hired: [],
  rejected: [],
};

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  closed: 'Closed',
};

/** Today in UTC, as the server compares deadlines. */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

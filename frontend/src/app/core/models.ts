/** Types of the backend API's JSON. Keep in step with `backend/src/db`. */

export type UserRole = 'candidate' | 'recruiter';
export type JobStatus = 'draft' | 'published' | 'closed';
export type Workplace = 'on_site' | 'hybrid' | 'remote';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'internship';
export type ApplicationStatus = 'submitted' | 'in_review' | 'interview' | 'rejected' | 'accepted';

export interface User {
  id: number;
  email: string;
  name: string;
  role: UserRole;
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
>;

export interface JobFilters {
  search?: string;
  location?: string;
  workplace?: Workplace | '';
  employmentType?: EmploymentType | '';
  status?: JobStatus | '';
}

export interface Application {
  id: number;
  jobId: number;
  candidateId: number;
  coverLetter: string;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateApplication extends Application {
  job: { title: string; company: string; status: JobStatus };
}

export interface JobApplication extends Application {
  candidate: { name: string; email: string };
}

export interface Registration {
  email: string;
  password: string;
  name: string;
  role: UserRole;
}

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

export const APPLICATION_LABELS: Record<ApplicationStatus, string> = {
  submitted: 'Submitted',
  in_review: 'In review',
  interview: 'Interview',
  rejected: 'Rejected',
  accepted: 'Accepted',
};

/** The changes the server allows; `rejected` and `accepted` are final. */
export const NEXT_APPLICATION_STATUSES: Record<ApplicationStatus, ApplicationStatus[]> = {
  submitted: ['in_review', 'rejected'],
  in_review: ['interview', 'rejected'],
  interview: ['accepted', 'rejected'],
  rejected: [],
  accepted: [],
};

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  closed: 'Closed',
};

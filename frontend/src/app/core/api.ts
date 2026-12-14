import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  ApplicationDetail,
  CandidateApplication,
  CatalogEntry,
  CatalogKind,
  Job,
  JobApplication,
  JobFilters,
  JobInput,
  JobPage,
  JobStatus,
  NewAccount,
  Registration,
  Stage,
  User,
  UserRole,
} from './models';

/** Turns a failed request into a sentence for the person using the page. */
export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Cannot reach the server. Check your connection and try again.';
    }

    const body: unknown = error.error;
    if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
      return body.error;
    }

    if (error.status >= 500) {
      return 'The server had a problem. Try again in a moment.';
    }
  }

  return 'Something went wrong. Try again.';
}

function query(filters: JobFilters): HttpParams {
  let params = new HttpParams();

  for (const [key, value] of Object.entries(filters)) {
    const trimmed = value?.trim(); // the server rejects a filter that is only spaces
    if (trimmed) {
      params = params.set(key, trimmed);
    }
  }

  return params;
}

export const PAGE_SIZE = 6;

/** One typed method per backend endpoint. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  // Accounts
  me(): Observable<User> {
    return this.http.get<{ user: User }>('/api/auth/me').pipe(map((r) => r.user));
  }

  login(email: string, password: string): Observable<User> {
    return this.http.post<{ user: User }>('/api/auth/login', { email, password }).pipe(map((r) => r.user));
  }

  register(registration: Registration): Observable<User> {
    return this.http.post<{ user: User }>('/api/auth/register', registration).pipe(map((r) => r.user));
  }

  logout(): Observable<void> {
    return this.http.post<void>('/api/auth/logout', {});
  }

  // Own profile
  rename(name: string): Observable<User> {
    return this.http.patch<{ user: User }>('/api/auth/me', { name }).pipe(map((r) => r.user));
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.put<void>('/api/auth/me/password', { currentPassword, newPassword });
  }

  mySkills(): Observable<CatalogEntry[]> {
    return this.http.get<{ skills: CatalogEntry[] }>('/api/auth/me/skills').pipe(map((r) => r.skills));
  }

  setMySkills(skillIds: number[]): Observable<CatalogEntry[]> {
    return this.http
      .put<{ skills: CatalogEntry[] }>('/api/auth/me/skills', { skillIds })
      .pipe(map((r) => r.skills));
  }

  // Administration
  users(): Observable<User[]> {
    return this.http.get<{ users: User[] }>('/api/admin/users').pipe(map((r) => r.users));
  }

  createUser(account: NewAccount): Observable<User> {
    return this.http.post<{ user: User }>('/api/admin/users', account).pipe(map((r) => r.user));
  }

  updateUser(id: number, changes: { role?: UserRole; active?: boolean }): Observable<User> {
    return this.http.patch<{ user: User }>(`/api/admin/users/${id}`, changes).pipe(map((r) => r.user));
  }

  deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/users/${id}`);
  }

  // Categories and skills
  catalog(kind: CatalogKind): Observable<CatalogEntry[]> {
    return this.http.get<Record<CatalogKind, CatalogEntry[]>>(`/api/${kind}`).pipe(map((r) => r[kind]));
  }

  addEntry(kind: CatalogKind, name: string): Observable<void> {
    return this.http.post<void>(`/api/admin/${kind}`, { name });
  }

  renameEntry(kind: CatalogKind, id: number, name: string): Observable<void> {
    return this.http.patch<void>(`/api/admin/${kind}/${id}`, { name });
  }

  deleteEntry(kind: CatalogKind, id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/${kind}/${id}`);
  }

  // Jobs
  jobs(filters: JobFilters = {}): Observable<JobPage> {
    return this.http.get<JobPage>('/api/jobs', { params: query(filters).set('pageSize', PAGE_SIZE) });
  }

  job(id: number): Observable<Job> {
    return this.http.get<{ job: Job }>(`/api/jobs/${id}`).pipe(map((r) => r.job));
  }

  recruiterJobs(filters: JobFilters = {}): Observable<Job[]> {
    return this.http
      .get<{ jobs: Job[] }>('/api/recruiter/jobs', { params: query(filters) })
      .pipe(map((r) => r.jobs));
  }

  createJob(job: JobInput & { status: 'draft' | 'published' }): Observable<Job> {
    return this.http.post<{ job: Job }>('/api/jobs', job).pipe(map((r) => r.job));
  }

  updateJob(id: number, changes: Partial<JobInput> & { status?: JobStatus }): Observable<Job> {
    return this.http.patch<{ job: Job }>(`/api/jobs/${id}`, changes).pipe(map((r) => r.job));
  }

  deleteJob(id: number): Observable<void> {
    return this.http.delete<void>(`/api/jobs/${id}`);
  }

  // Applications
  apply(jobId: number, coverLetter: string): Observable<void> {
    return this.http.post<void>(`/api/jobs/${jobId}/applications`, { coverLetter });
  }

  myApplications(): Observable<CandidateApplication[]> {
    return this.http
      .get<{ applications: CandidateApplication[] }>('/api/applications')
      .pipe(map((r) => r.applications));
  }

  jobApplications(jobId: number): Observable<JobApplication[]> {
    return this.http
      .get<{ applications: JobApplication[] }>(`/api/jobs/${jobId}/applications`)
      .pipe(map((r) => r.applications));
  }

  withdraw(applicationId: number): Observable<void> {
    return this.http.post<void>(`/api/applications/${applicationId}/withdraw`, {});
  }

  setStage(applicationId: number, stage: Stage): Observable<void> {
    return this.http.patch<void>(`/api/applications/${applicationId}`, { stage });
  }

  applicationDetail(id: number): Observable<ApplicationDetail> {
    return this.http.get<ApplicationDetail>(`/api/applications/${id}`);
  }

  addNote(applicationId: number, text: string): Observable<ApplicationDetail> {
    return this.http.post<ApplicationDetail>(`/api/applications/${applicationId}/notes`, { text });
  }
}

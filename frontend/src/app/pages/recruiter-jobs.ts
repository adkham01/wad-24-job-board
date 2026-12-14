import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { JOB_STATUS_LABELS, Job, JobStatus } from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';

@Component({
  imports: [DatePipe, RouterLink, State],
  template: `
    <div class="page-head">
      <h1>{{ auth.isAdmin() ? 'All postings' : 'My postings' }}</h1>
      <a class="button primary" routerLink="/recruiter/jobs/new">New posting</a>
    </div>

    <label class="toolbar">
      Status
      <select #filter (change)="show(filter.value)">
        <option value="">All</option>
        @for (option of statuses; track option[0]) {
          <option [value]="option[0]">{{ option[1] }}</option>
        }
      </select>
    </label>

    <p role="status">{{ notice() }}</p>
    @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }

    @let current = jobs.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading your postings…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="jobs.load()" /> }
      @case ('loaded') {
        @if (current.data.length === 0) {
          <app-state
            kind="empty"
            [message]="filter.value ? 'No postings have this status.' : 'You have not posted any jobs yet.'"
          />
        } @else {
          <ul class="cards">
            @for (job of current.data; track job.id) {
              <li class="card">
                <h2><a [routerLink]="['/jobs', job.id]">{{ job.title }}</a></h2>
                <p>{{ job.company }} · {{ job.location }}</p>
                <p><span class="badge">{{ labels[job.status] }}</span></p>
                <p class="muted">Apply by {{ job.deadline | date: 'mediumDate' }}</p>
                <div class="actions">
                  <a class="button" [routerLink]="['/recruiter/jobs', job.id, 'edit']">Edit</a>
                  @if (job.status !== 'draft') {
                    <a class="button" [routerLink]="['/recruiter/jobs', job.id, 'applications']">Applications</a>
                  }
                  @switch (job.status) {
                    @case ('draft') {
                      <button type="button" class="button primary" [disabled]="busy()" (click)="setStatus(job, 'published')">Publish</button>
                    }
                    @case ('published') {
                      <button type="button" class="button" [disabled]="busy()" (click)="setStatus(job, 'closed')">Close</button>
                    }
                  }
                  <button type="button" class="button danger" [disabled]="busy()" (click)="remove(job)">Delete</button>
                </div>
              </li>
            }
          </ul>
        }
      }
    }
  `,
})
export class RecruiterJobs implements OnInit {
  private readonly api = inject(Api);
  protected readonly auth = inject(Auth);
  private status: JobStatus | '' = '';
  protected readonly jobs = loader(() => this.api.recruiterJobs({ status: this.status }));
  protected readonly labels = JOB_STATUS_LABELS;
  protected readonly statuses = Object.entries(JOB_STATUS_LABELS);
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');

  ngOnInit(): void {
    this.jobs.load();
  }

  protected show(status: string): void {
    this.status = status as JobStatus | '';
    this.notice.set('');
    this.error.set('');
    this.jobs.load();
  }

  protected setStatus(job: Job, status: JobStatus): Promise<void> {
    const done = status === 'closed' ? 'Closed' : 'Published';
    return this.act(this.api.updateJob(job.id, { status }), `${done} “${job.title}”.`);
  }

  protected async remove(job: Job): Promise<void> {
    if (window.confirm(`Delete “${job.title}”? This cannot be undone.`)) {
      await this.act(this.api.deleteJob(job.id), `Deleted “${job.title}”.`);
    }
  }

  /** Runs one change, reports the outcome and reloads, since the list may be out of date. */
  private async act(change: Observable<unknown>, done: string): Promise<void> {
    this.busy.set(true);
    this.notice.set('');
    this.error.set('');
    try {
      await firstValueFrom(change);
      this.notice.set(done);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
      this.jobs.load();
    }
  }
}

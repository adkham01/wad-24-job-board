import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import {
  APPLICATION_LABELS,
  ApplicationStatus,
  JobApplication,
  NEXT_APPLICATION_STATUSES,
} from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';

const ACTIONS: Record<ApplicationStatus, string> = {
  submitted: '', // nothing moves back to submitted
  in_review: 'Start review',
  interview: 'Invite to interview',
  accepted: 'Accept',
  rejected: 'Reject',
};

/** A recruiter's review of the people who applied to one of their postings. */
@Component({
  imports: [DatePipe, RouterLink, State],
  template: `
    <p><a routerLink="/recruiter/jobs">← My postings</a></p>

    <p role="status">{{ notice() }}</p>
    @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }

    @let current = review.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading applications…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="review.load()" /> }
      @case ('loaded') {
        <h1>Applications for {{ current.data.job.title }}</h1>
        @if (current.data.applications.length === 0) {
          <app-state kind="empty" message="Nobody has applied yet." />
        } @else {
          <ul class="cards single">
            @for (application of current.data.applications; track application.id) {
              <li class="card">
                <h2>{{ application.candidate.name }}</h2>
                <p><a [href]="'mailto:' + application.candidate.email">{{ application.candidate.email }}</a></p>
                <p><span class="badge">{{ labels[application.status] }}</span></p>
                <p class="muted">Applied {{ application.createdAt | date: 'mediumDate' }}</p>
                <p class="description">{{ application.coverLetter }}</p>
                <div class="actions">
                  @for (status of next[application.status]; track status) {
                    <button
                      type="button"
                      class="button"
                      [class.danger]="status === 'rejected'"
                      [disabled]="busy()"
                      (click)="setStatus(application, status)"
                    >
                      {{ actions[status] }}
                    </button>
                  }
                </div>
              </li>
            }
          </ul>
        }
      }
    }
  `,
})
export class JobApplications implements OnInit {
  private readonly api = inject(Api);
  /** Bound from the `:id` route parameter. */
  readonly id = input.required<string>();
  protected readonly review = loader(() =>
    forkJoin({
      job: this.api.job(Number(this.id())),
      applications: this.api.jobApplications(Number(this.id())),
    }),
  );
  protected readonly labels = APPLICATION_LABELS;
  protected readonly next = NEXT_APPLICATION_STATUSES;
  protected readonly actions = ACTIONS;
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');

  ngOnInit(): void {
    this.review.load();
  }

  protected async setStatus(application: JobApplication, status: ApplicationStatus): Promise<void> {
    const { name } = application.candidate;
    const final = NEXT_APPLICATION_STATUSES[status].length === 0;
    if (final && !window.confirm(`${ACTIONS[status]} ${name}? This cannot be changed later.`)) {
      return;
    }

    this.busy.set(true);
    this.notice.set('');
    this.error.set('');
    try {
      await firstValueFrom(this.api.setApplicationStatus(application.id, status));
      this.notice.set(`${name}: ${APPLICATION_LABELS[status]}.`);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
      this.review.load(); // also after a failure: the status may have changed elsewhere
    }
  }
}

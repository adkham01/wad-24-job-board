import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import {
  JobApplication,
  NEXT_STAGES,
  STAGE_LABELS,
  Stage,
} from '../core/models';
import { ApplicationHistory } from './application-history';
import { State } from '../ui/state';
import { loader } from '../ui/loader';

const ACTIONS: Record<Stage, string> = {
  new: '', // nothing moves back to new
  screening: 'Start screening',
  interview: 'Invite to interview',
  offer: 'Make an offer',
  hired: 'Mark as hired',
  rejected: 'Reject',
};

/** A recruiter's review of the people who applied to one of their postings. */
@Component({
  imports: [ApplicationHistory, DatePipe, RouterLink, State],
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
                <p><span class="badge">{{ application.withdrawnAt ? 'Withdrawn' : labels[application.stage] }}</span></p>
                @if (application.skillMatch.percent !== null) {
                  <p>Skill match: <strong>{{ application.skillMatch.percent }}%</strong>
                    <span class="muted">({{ application.skillMatch.matched }} of {{ application.skillMatch.required }})</span></p>
                }
                <p class="muted">Applied {{ application.createdAt | date: 'mediumDate' }}</p>
                <p class="description">{{ application.coverLetter }}</p>
                <div class="actions">
                  @for (stage of application.withdrawnAt ? [] : next[application.stage]; track stage) {
                    <button
                      type="button"
                      class="button"
                      [class.danger]="stage === 'rejected'"
                      [disabled]="busy()"
                      (click)="setStage(application, stage)"
                    >
                      {{ actions[stage] }}
                    </button>
                  }
                </div>
                <p>
                  <button type="button" class="button" [attr.aria-expanded]="shown().has(application.id)" (click)="toggle(application.id)">
                    Notes and history
                  </button>
                </p>
                @if (shown().has(application.id)) {
                  <app-application-history [applicationId]="application.id" />
                }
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
  protected readonly labels = STAGE_LABELS;
  protected readonly next = NEXT_STAGES;
  protected readonly shown = signal(new Set<number>());
  protected readonly actions = ACTIONS;
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');

  ngOnInit(): void {
    this.review.load();
  }

  protected toggle(id: number): void {
    const next = new Set(this.shown());
    if (!next.delete(id)) next.add(id);
    this.shown.set(next);
  }

  protected async setStage(application: JobApplication, stage: Stage): Promise<void> {
    const { name } = application.candidate;
    const final = NEXT_STAGES[stage].length === 0;
    if (final && !window.confirm(`${ACTIONS[stage]}: ${name}? This cannot be changed later.`)) {
      return;
    }

    this.busy.set(true);
    this.notice.set('');
    this.error.set('');
    try {
      await firstValueFrom(this.api.setStage(application.id, stage));
      this.notice.set(`${name}: ${STAGE_LABELS[stage]}.`);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
      this.review.load(); // also after a failure: the stage may have changed elsewhere
    }
  }
}

import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { EMPLOYMENT_LABELS, JOB_STATUS_LABELS, WORKPLACE_LABELS } from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';
import { salaryRange } from '../ui/format';
import { ApplyForm } from './apply-form';

@Component({
  imports: [ApplyForm, DatePipe, RouterLink, State],
  template: `
    <p><a routerLink="/">← All jobs</a></p>

    @let current = job.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading job…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="job.load()" /> }
      @case ('loaded') {
        @let j = current.data;
        <article>
          <h1>{{ j.title }}</h1>
          <p>{{ j.company }} · {{ j.location }}</p>
          <p class="muted">
            {{ workplaceLabels[j.workplace] }} · {{ employmentLabels[j.employmentType] }}
            @if (salary(j); as range) { · {{ range }} }
          </p>
          <p class="muted">Posted {{ j.createdAt | date: 'mediumDate' }}</p>
          <p class="description">{{ j.description }}</p>
        </article>

        @if (auth.user()?.id === j.recruiterId) {
          <section aria-labelledby="owner-heading" class="card">
            <h2 id="owner-heading">Your posting</h2>
            <p><span class="badge">{{ statusLabels[j.status] }}</span></p>
            <p class="actions">
              <a [routerLink]="['/recruiter/jobs', j.id, 'edit']">Edit posting</a>
              @if (j.status !== 'draft') {
                <a [routerLink]="['/recruiter/jobs', j.id, 'applications']">Review applications</a>
              }
            </p>
          </section>
        } @else {
          <section aria-labelledby="apply-heading" class="card">
            <h2 id="apply-heading">Apply</h2>
            @if (!auth.user()) {
              <p><a routerLink="/login" [queryParams]="{ next: '/jobs/' + j.id }">Sign in</a> as a candidate to apply.</p>
            } @else if (auth.isCandidate()) {
              <app-apply-form [jobId]="j.id" />
            } @else {
              <p class="muted">Recruiter accounts cannot apply to jobs.</p>
            }
          </section>
        }
      }
    }
  `,
})
export class JobDetail implements OnInit {
  private readonly api = inject(Api);
  protected readonly auth = inject(Auth);
  /** Bound from the `:id` route parameter. */
  readonly id = input.required<string>();
  protected readonly job = loader(() => this.api.job(Number(this.id())));
  protected readonly workplaceLabels = WORKPLACE_LABELS;
  protected readonly employmentLabels = EMPLOYMENT_LABELS;
  protected readonly statusLabels = JOB_STATUS_LABELS;
  protected readonly salary = salaryRange;

  ngOnInit(): void {
    this.job.load();
  }
}

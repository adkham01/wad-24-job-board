import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import { CandidateApplication, NEXT_STAGES, STAGE_LABELS, today } from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';

@Component({
  imports: [DatePipe, RouterLink, State],
  template: `
    <h1>My applications</h1>
    @let current = applications.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading your applications…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="applications.load()" /> }
      @case ('loaded') {
        <p role="status">{{ notice() }}</p>
        @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }
        @if (current.data.length === 0) {
          <app-state kind="empty" message="You have not applied to any jobs yet.">
            <a class="button" routerLink="/">Browse jobs</a>
          </app-state>
        } @else {
          <ul class="cards">
            @for (application of current.data; track application.id) {
              <li class="card">
                <h2>
                  @if (isOpen(application)) {
                    <a [routerLink]="['/jobs', application.jobId]">{{ application.job.title }}</a>
                  } @else {
                    {{ application.job.title }}
                  }
                </h2>
                <p>{{ application.job.company }}</p>
                <p><span class="badge">{{ application.withdrawnAt ? 'Withdrawn' : labels[application.stage] }}</span></p>
                <p class="muted">
                  Applied {{ application.createdAt | date: 'mediumDate' }}
                  @if (application.updatedAt !== application.createdAt) {
                    · updated {{ application.updatedAt | date: 'mediumDate' }}
                  }
                </p>
                @if (!isOpen(application)) {
                  <p class="muted">This posting no longer accepts applications.</p>
                }
                <details>
                  <summary>Your cover letter</summary>
                  <p class="description">{{ application.coverLetter }}</p>
                </details>
                @if (canWithdraw(application)) {
                  <p><button type="button" class="button danger" [disabled]="busy()" (click)="withdraw(application)">Withdraw</button></p>
                }
              </li>
            }
          </ul>
        }
      }
    }
  `,
})
export class MyApplications implements OnInit {
  private readonly api = inject(Api);
  protected readonly applications = loader(() => this.api.myApplications());
  protected readonly labels = STAGE_LABELS;
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');

  ngOnInit(): void {
    this.applications.load();
  }

  protected isOpen({ job }: CandidateApplication): boolean {
    return job.status === 'published' && job.deadline >= today();
  }

  protected canWithdraw({ stage, withdrawnAt }: CandidateApplication): boolean {
    return !withdrawnAt && NEXT_STAGES[stage].length > 0;
  }

  protected async withdraw(application: CandidateApplication): Promise<void> {
    const { title } = application.job;
    if (!window.confirm(`Withdraw your application for “${title}”? You cannot apply again.`)) return;

    this.busy.set(true);
    this.notice.set('');
    this.error.set('');
    try {
      await firstValueFrom(this.api.withdraw(application.id), { defaultValue: undefined });
      this.notice.set(`Withdrew your application for “${title}”.`);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
      this.applications.load();
    }
  }
}

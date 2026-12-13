import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { APPLICATION_LABELS } from '../core/models';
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
        @if (current.data.length === 0) {
          <app-state kind="empty" message="You have not applied to any jobs yet.">
            <a class="button" routerLink="/">Browse jobs</a>
          </app-state>
        } @else {
          <ul class="cards">
            @for (application of current.data; track application.id) {
              <li class="card">
                <h2>
                  @if (application.job.status === 'published') {
                    <a [routerLink]="['/jobs', application.jobId]">{{ application.job.title }}</a>
                  } @else {
                    {{ application.job.title }}
                  }
                </h2>
                <p>{{ application.job.company }}</p>
                <p><span class="badge">{{ labels[application.status] }}</span></p>
                <p class="muted">
                  Applied {{ application.createdAt | date: 'mediumDate' }}
                  @if (application.updatedAt !== application.createdAt) {
                    · updated {{ application.updatedAt | date: 'mediumDate' }}
                  }
                </p>
                @if (application.job.status !== 'published') {
                  <p class="muted">This posting is closed.</p>
                }
                <details>
                  <summary>Your cover letter</summary>
                  <p class="description">{{ application.coverLetter }}</p>
                </details>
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
  protected readonly labels = APPLICATION_LABELS;

  ngOnInit(): void {
    this.applications.load();
  }
}

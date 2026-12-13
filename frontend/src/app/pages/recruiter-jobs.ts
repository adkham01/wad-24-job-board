import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { JOB_STATUS_LABELS } from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';

@Component({
  imports: [RouterLink, State],
  template: `
    <h1>My postings</h1>
    @let current = jobs.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading your postings…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="jobs.load()" /> }
      @case ('loaded') {
        @if (current.data.length === 0) {
          <app-state kind="empty" message="You have not posted any jobs yet." />
        } @else {
          <ul class="cards">
            @for (job of current.data; track job.id) {
              <li class="card">
                <h2><a [routerLink]="['/jobs', job.id]">{{ job.title }}</a></h2>
                <p>{{ job.company }} · {{ job.location }}</p>
                <p><span class="badge">{{ labels[job.status] }}</span></p>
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
  protected readonly jobs = loader(() => this.api.recruiterJobs());
  protected readonly labels = JOB_STATUS_LABELS;

  ngOnInit(): void {
    this.jobs.load();
  }
}

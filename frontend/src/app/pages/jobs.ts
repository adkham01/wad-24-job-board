import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { EMPLOYMENT_LABELS, WORKPLACE_LABELS } from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';
import { salaryRange } from '../ui/format';

@Component({
  imports: [ReactiveFormsModule, RouterLink, State],
  template: `
    <h1>Find a job</h1>

    <form class="filters" [formGroup]="filters" (ngSubmit)="jobs.load()" role="search">
      <label>Search <input type="search" formControlName="search" placeholder="Title, company or keyword" /></label>
      <label>Location <input type="text" formControlName="location" /></label>
      <label>
        Workplace
        <select formControlName="workplace">
          <option value="">Any</option>
          @for (option of workplaces; track option[0]) {
            <option [value]="option[0]">{{ option[1] }}</option>
          }
        </select>
      </label>
      <label>
        Type
        <select formControlName="employmentType">
          <option value="">Any</option>
          @for (option of types; track option[0]) {
            <option [value]="option[0]">{{ option[1] }}</option>
          }
        </select>
      </label>
      <button class="button primary" type="submit">Search</button>
    </form>

    @let current = jobs.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading jobs…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="jobs.load()" /> }
      @case ('loaded') {
        @if (current.data.length === 0) {
          <app-state kind="empty" message="No jobs match your search." />
        } @else {
          <p class="muted" role="status">{{ current.data.length }} job{{ current.data.length === 1 ? '' : 's' }} found</p>
          <ul class="cards">
            @for (job of current.data; track job.id) {
              <li class="card">
                <h2><a [routerLink]="['/jobs', job.id]">{{ job.title }}</a></h2>
                <p>{{ job.company }} · {{ job.location }}</p>
                <p class="muted">
                  {{ workplaceLabels[job.workplace] }} · {{ employmentLabels[job.employmentType] }}
                  @if (salary(job); as range) { · {{ range }} }
                </p>
              </li>
            }
          </ul>
        }
      }
    }
  `,
})
export class Jobs implements OnInit {
  private readonly api = inject(Api);
  protected readonly filters = inject(FormBuilder).nonNullable.group({
    search: '',
    location: '',
    workplace: '',
    employmentType: '',
  });
  protected readonly jobs = loader(() => this.api.jobs(this.filters.getRawValue() as never));
  protected readonly workplaces = Object.entries(WORKPLACE_LABELS);
  protected readonly types = Object.entries(EMPLOYMENT_LABELS);
  protected readonly workplaceLabels = WORKPLACE_LABELS;
  protected readonly employmentLabels = EMPLOYMENT_LABELS;
  protected readonly salary = salaryRange;

  ngOnInit(): void {
    this.jobs.load();
  }
}

import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { EMPLOYMENT_LABELS, JobFilters, WORKPLACE_LABELS } from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';
import { salaryRange } from '../ui/format';

@Component({
  imports: [ReactiveFormsModule, RouterLink, State],
  template: `
    <h1>Find a job</h1>

    <form class="filters" [formGroup]="filters" (ngSubmit)="search()" role="search">
      <label>Search <input type="search" formControlName="search" maxlength="150" placeholder="Title, company or keyword" /></label>
      <label>Location <input type="text" formControlName="location" maxlength="150" /></label>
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
      <button class="button" type="button" (click)="clear()">Clear</button>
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
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly filters = inject(FormBuilder).nonNullable.group({
    search: '',
    location: '',
    workplace: '',
    employmentType: '',
  });
  protected readonly jobs = loader(() => this.api.jobs(this.filters.getRawValue() as JobFilters));
  protected readonly workplaces = Object.entries(WORKPLACE_LABELS);
  protected readonly types = Object.entries(EMPLOYMENT_LABELS);
  protected readonly workplaceLabels = WORKPLACE_LABELS;
  protected readonly employmentLabels = EMPLOYMENT_LABELS;
  protected readonly salary = salaryRange;

  /** The URL holds the filters, so Back and shared links show the same results. */
  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.filters.setValue({
        search: params.get('search') ?? '',
        location: params.get('location') ?? '',
        workplace: params.get('workplace') ?? '',
        employmentType: params.get('employmentType') ?? '',
      });
      this.jobs.load();
    });
  }

  protected async search(): Promise<void> {
    const queryParams = Object.fromEntries(
      Object.entries(this.filters.getRawValue()).filter(([, value]) => value.trim() !== ''),
    );
    const target = this.router.createUrlTree([], { relativeTo: this.route, queryParams });

    if (this.router.serializeUrl(target) === this.router.url) {
      this.jobs.load(); // same filters: the URL will not change, so ask again
    } else {
      await this.router.navigateByUrl(target);
    }
  }

  protected async clear(): Promise<void> {
    this.filters.reset();
    await this.search();
  }
}

import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { Api } from '../core/api';
import { EMPLOYMENT_LABELS, JobFilters, JobPage, WORKPLACE_LABELS } from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';
import { salaryRange } from '../ui/format';

@Component({
  imports: [DatePipe, ReactiveFormsModule, RouterLink, State],
  template: `
    <h1>Find a job</h1>

    <form class="filters" [formGroup]="filters" (ngSubmit)="search()" role="search">
      <label>Search <input type="search" formControlName="search" maxlength="150" placeholder="Title, company or keyword" /></label>
      <label>Location <input type="text" formControlName="location" maxlength="150" /></label>
      <label>
        Category
        <select formControlName="category">
          <option value="">Any</option>
          @for (category of categories(); track category.id) {
            <option [value]="'' + category.id">{{ category.name }}</option>
          }
        </select>
      </label>
      <label>Salary at least <input type="text" formControlName="salary" inputmode="numeric" pattern="[0-9]*" maxlength="12" /></label>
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
      <label>
        Sort by
        <select formControlName="sort">
          <option value="">Newest</option>
          <option value="deadline">Closing soonest</option>
          <option value="salary">Highest salary</option>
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
        @if (current.data.jobs.length === 0) {
          <app-state kind="empty" message="No jobs match your search." />
        } @else {
          <p class="muted" role="status">{{ current.data.total }} job{{ current.data.total === 1 ? '' : 's' }} found</p>
          <ul class="cards">
            @for (job of current.data.jobs; track job.id) {
              <li class="card">
                <h2><a [routerLink]="['/jobs', job.id]">{{ job.title }}</a></h2>
                <p>{{ job.company }} · {{ job.location }}</p>
                <p class="muted">
                  {{ job.category }} · {{ workplaceLabels[job.workplace] }} · {{ employmentLabels[job.employmentType] }}
                  @if (salary(job); as range) { · {{ range }} }
                </p>
                <p class="muted">Apply by {{ job.deadline | date: 'mediumDate' }}</p>
              </li>
            }
          </ul>
          @let pages = pageCount(current.data);
          @if (pages > 1) {
            <nav class="pager" aria-label="Pages">
              <button type="button" class="button" [disabled]="current.data.page <= 1" (click)="go(current.data.page - 1)">Previous</button>
              <span>Page {{ current.data.page }} of {{ pages }}</span>
              <button type="button" class="button" [disabled]="current.data.page >= pages" (click)="go(current.data.page + 1)">Next</button>
            </nav>
          }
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
    category: '',
    salary: '',
    workplace: '',
    employmentType: '',
    sort: '',
  });
  private page = '';
  protected readonly categories = toSignal(this.api.catalog('categories').pipe(catchError(() => of([]))), {
    initialValue: [],
  });
  protected readonly jobs = loader(() =>
    this.api.jobs({ ...(this.filters.getRawValue() as JobFilters), page: this.page }),
  );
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
        category: params.get('category') ?? '',
        salary: params.get('salary') ?? '',
        workplace: params.get('workplace') ?? '',
        employmentType: params.get('employmentType') ?? '',
        sort: params.get('sort') ?? '',
      });
      this.page = params.get('page') ?? '';
      this.jobs.load();
    });
  }

  protected pageCount({ total, pageSize }: JobPage): number {
    return Math.ceil(total / pageSize);
  }

  protected async go(page: number): Promise<void> {
    await this.router.navigate([], { relativeTo: this.route, queryParams: { page }, queryParamsHandling: 'merge' });
  }

  /** A new search starts from the first page. */
  protected async search(): Promise<void> {
    if (!/^\d*$/.test(this.filters.controls.salary.value.trim())) {
      this.filters.controls.salary.setValue('');
    }

    this.page = '';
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

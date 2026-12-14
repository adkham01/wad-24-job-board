import { Component, OnInit, inject, input, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, firstValueFrom, forkJoin, of, tap } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import {
  CatalogEntry,
  EMPLOYMENT_LABELS,
  EmploymentType,
  Job,
  JobInput,
  WORKPLACE_LABELS,
  Workplace,
} from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';

/** Matches the server, which trims text before requiring it. */
function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { required: true };
}

function wholeAmount({ value }: AbstractControl<number | null>): ValidationErrors | null {
  return value === null || (Number.isSafeInteger(value) && value >= 0) ? null : { amount: true };
}

function salaryOrder(group: AbstractControl): ValidationErrors | null {
  const { salaryMin, salaryMax } = group.value as JobInput;
  return salaryMin !== null && salaryMax !== null && salaryMin > salaryMax
    ? { salaryOrder: true }
    : null;
}

/** Creates a posting, or edits one when the route has an id. */
@Component({
  imports: [ReactiveFormsModule, RouterLink, State],
  template: `
    <p><a routerLink="/recruiter/jobs">← My postings</a></p>
    <h1>{{ id() ? 'Edit posting' : 'New posting' }}</h1>

    @let current = job.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading posting…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="job.load()" /> }
      @case ('loaded') {
        @if (current.data && current.data.recruiterId !== auth.user()?.id && !auth.isAdmin()) {
          <p class="state state-error" role="alert">You can only edit your own postings.</p>
        } @else {
          @let draft = !current.data || current.data.status === 'draft';
          <form class="form wide" [formGroup]="form" (ngSubmit)="save()">
            <label>Title <input type="text" formControlName="title" required maxlength="150" /></label>
            <label>Company <input type="text" formControlName="company" required maxlength="150" /></label>
            <label>Location <input type="text" formControlName="location" required maxlength="150" /></label>
            <label>
              Category
              <select formControlName="categoryId" required>
                <option [ngValue]="null" disabled>Choose a category</option>
                @for (category of choices().categories; track category.id) {
                  <option [ngValue]="category.id">{{ category.name }}</option>
                }
              </select>
            </label>
            <label>Apply by <input type="date" formControlName="deadline" required /></label>
            @if (choices().skills.length) {
              <fieldset class="choices">
                <legend>Required skills</legend>
                @for (skill of choices().skills; track skill.id) {
                  <label class="choice">
                    <input type="checkbox" [checked]="skillIds().has(skill.id)" (change)="toggle(skill.id)" />
                    {{ skill.name }}
                  </label>
                }
              </fieldset>
            }
            <label>
              Workplace
              <select formControlName="workplace">
                @for (option of workplaces; track option[0]) {
                  <option [value]="option[0]">{{ option[1] }}</option>
                }
              </select>
            </label>
            <label>
              Type
              <select formControlName="employmentType">
                @for (option of types; track option[0]) {
                  <option [value]="option[0]">{{ option[1] }}</option>
                }
              </select>
            </label>
            <label>Lowest yearly salary (optional) <input type="number" formControlName="salaryMin" min="0" step="1" /></label>
            <label>Highest yearly salary (optional) <input type="number" formControlName="salaryMax" min="0" step="1" /></label>
            <label>
              Description
              <textarea formControlName="description" rows="10" required maxlength="10000"></textarea>
            </label>
            @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }
            <div class="actions">
              <button class="button primary" type="submit" [disabled]="busy()">
                {{ draft ? 'Save draft' : 'Save changes' }}
              </button>
              @if (draft) {
                <button class="button" type="button" [disabled]="busy()" (click)="save(true)">Publish</button>
              }
              <a routerLink="/recruiter/jobs">Cancel</a>
            </div>
          </form>
        }
      }
    }
  `,
})
export class JobForm implements OnInit {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly auth = inject(Auth);
  /** Bound from the `:id` route parameter; absent for a new posting. */
  readonly id = input<string>();

  protected readonly form = inject(FormBuilder).group(
    {
      title: inject(FormBuilder).nonNullable.control('', notBlank),
      company: inject(FormBuilder).nonNullable.control('', notBlank),
      location: inject(FormBuilder).nonNullable.control('', notBlank),
      categoryId: inject(FormBuilder).control<number | null>(null, Validators.required),
      deadline: inject(FormBuilder).nonNullable.control('', Validators.required),
      workplace: inject(FormBuilder).nonNullable.control<Workplace>('on_site', Validators.required),
      employmentType: inject(FormBuilder).nonNullable.control<EmploymentType>('full_time'),
      salaryMin: inject(FormBuilder).control<number | null>(null, wholeAmount),
      salaryMax: inject(FormBuilder).control<number | null>(null, wholeAmount),
      description: inject(FormBuilder).nonNullable.control('', notBlank),
    },
    { validators: salaryOrder },
  );

  /** The posting being edited, or undefined for a new one. */
  protected readonly job = loader<Job | undefined>(() =>
    this.id()
      ? this.api.job(Number(this.id())).pipe(
          tap((job) => {
            this.form.patchValue(job);
            this.skillIds.set(new Set(job.skills.map((skill) => skill.id)));
          }),
        )
      : of(undefined),
  );
  /** Categories and skills to choose from. */
  protected readonly choices = toSignal(
    forkJoin({ categories: this.api.catalog('categories'), skills: this.api.catalog('skills') }).pipe(
      catchError(() => {
        this.error.set('Could not load categories and skills. Reload the page.');
        return of({ categories: [], skills: [] });
      }),
    ),
    { initialValue: { categories: [] as CatalogEntry[], skills: [] as CatalogEntry[] } },
  );
  protected readonly skillIds = signal(new Set<number>());
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly workplaces = Object.entries(WORKPLACE_LABELS);
  protected readonly types = Object.entries(EMPLOYMENT_LABELS);

  ngOnInit(): void {
    this.job.load();
  }

  protected toggle(id: number): void {
    const next = new Set(this.skillIds());
    if (!next.delete(id)) next.add(id);
    this.skillIds.set(next);
  }

  async save(publish = false): Promise<void> {
    if (this.form.invalid) {
      this.error.set(this.problem());
      return;
    }

    this.busy.set(true);
    this.error.set('');
    try {
      const value = this.form.getRawValue();
      const input: JobInput = { ...value, categoryId: value.categoryId!, skillIds: [...this.skillIds()] };
      const id = this.id();
      await firstValueFrom(
        id
          ? this.api.updateJob(Number(id), publish ? { ...input, status: 'published' } : input)
          : this.api.createJob({ ...input, status: publish ? 'published' : 'draft' }),
      );
      await this.router.navigateByUrl('/recruiter/jobs');
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private problem(): string {
    const { salaryMin, salaryMax } = this.form.controls;
    if (salaryMin.invalid || salaryMax.invalid) return 'Salaries must be whole numbers, 0 or more.';
    if (this.form.hasError('salaryOrder')) return 'The lowest salary is above the highest.';
    return 'Fill in the title, company, location, category, deadline and description.';
  }
}

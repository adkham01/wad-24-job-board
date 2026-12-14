import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom, forkJoin, tap } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { ROLE_LABELS } from '../core/models';
import { loader } from '../ui/loader';
import { State } from '../ui/state';

@Component({
  imports: [ReactiveFormsModule, State],
  template: `
    <h1>My profile</h1>
    @if (auth.user(); as user) { <p class="muted">{{ user.email }} · {{ labels[user.role] }}</p> }
    <p role="status">{{ notice() }}</p>
    @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }

    <h2>Name</h2>
    <form class="form" [formGroup]="profile" (ngSubmit)="saveName()">
      <label>Name <input type="text" formControlName="name" autocomplete="name" required maxlength="100" /></label>
      <button class="button primary" type="submit" [disabled]="busy()">Save name</button>
    </form>

    <h2>Skills</h2>
    @let current = skills.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading skills…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="skills.load()" /> }
      @case ('loaded') {
        @if (current.data.all.length === 0) {
          <app-state kind="empty" message="No skills have been added yet." />
        } @else {
          <fieldset class="choices">
            <legend class="muted">Choose the skills you have</legend>
            @for (skill of current.data.all; track skill.id) {
              <label class="choice">
                <input type="checkbox" [checked]="chosen().has(skill.id)" (change)="toggle(skill.id)" />
                {{ skill.name }}
              </label>
            }
          </fieldset>
          <button type="button" class="button primary" [disabled]="busy()" (click)="saveSkills()">Save skills</button>
        }
      }
    }

    <h2>Password</h2>
    <form class="form" [formGroup]="password" (ngSubmit)="savePassword()">
      <label>
        Current password
        <input type="password" formControlName="current" autocomplete="current-password" required />
      </label>
      <label>
        New password
        <input type="password" formControlName="next" autocomplete="new-password" required minlength="8" maxlength="128" />
      </label>
      <button class="button primary" type="submit" [disabled]="busy()">Change password</button>
    </form>
  `,
})
export class Profile implements OnInit {
  private readonly api = inject(Api);
  private readonly builder = inject(FormBuilder).nonNullable;
  protected readonly auth = inject(Auth);
  protected readonly labels = ROLE_LABELS;
  protected readonly profile = this.builder.group({
    name: [this.auth.user()?.name ?? '', [Validators.required, Validators.pattern(/\S/)]],
  });
  protected readonly password = this.builder.group({
    current: ['', Validators.required],
    next: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
  });
  protected readonly chosen = signal(new Set<number>());
  protected readonly skills = loader(() =>
    forkJoin({ all: this.api.catalog('skills'), mine: this.api.mySkills() }).pipe(
      tap(({ mine }) => this.chosen.set(new Set(mine.map((skill) => skill.id)))),
    ),
  );
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');

  ngOnInit(): void {
    this.skills.load();
  }

  protected toggle(id: number): void {
    const next = new Set(this.chosen());
    if (!next.delete(id)) next.add(id);
    this.chosen.set(next);
  }

  protected saveName(): Promise<void> {
    if (this.profile.invalid) return this.reject('Enter your name.');

    return this.run('Name saved.', async () => {
      this.auth.user.set(await firstValueFrom(this.api.rename(this.profile.getRawValue().name)));
    });
  }

  protected saveSkills(): Promise<void> {
    return this.run('Skills saved.', async () => {
      await firstValueFrom(this.api.setMySkills([...this.chosen()]));
    });
  }

  protected savePassword(): Promise<void> {
    if (this.password.invalid) return this.reject('Enter your current password and a new one of 8 to 128 characters.');
    const { current, next } = this.password.getRawValue();

    return this.run('Password changed. Other devices have been signed out.', async () => {
      await firstValueFrom(this.api.changePassword(current, next));
      this.password.reset();
    });
  }

  private reject(message: string): Promise<void> {
    this.notice.set('');
    this.error.set(message);
    return Promise.resolve();
  }

  private async run(done: string, work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.notice.set('');
    this.error.set('');
    try {
      await work();
      this.notice.set(done);
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}

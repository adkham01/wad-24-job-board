import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, firstValueFrom } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { ROLE_LABELS, User, UserRole } from '../core/models';
import { loader } from '../ui/loader';
import { State } from '../ui/state';

@Component({
  imports: [ReactiveFormsModule, State],
  template: `
    <h1>Users</h1>
    <p role="status">{{ notice() }}</p>
    @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }

    @let current = users.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading users…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="users.load()" /> }
      @case ('loaded') {
        <ul class="cards">
          @for (user of current.data; track user.id) {
            <li class="card">
              <h2>{{ user.name }}</h2>
              <p>{{ user.email }}</p>
              @if (!user.active) { <p><span class="badge">Disabled</span></p> }
              @if (user.id === auth.user()?.id) {
                <p class="muted">{{ labels[user.role] }} · this is you</p>
              } @else {
                <label class="toolbar">
                  Role
                  <select #role [disabled]="busy()" (change)="setRole(user, role.value)">
                    @for (option of roles; track option[0]) {
                      <option [value]="option[0]" [selected]="option[0] === user.role">{{ option[1] }}</option>
                    }
                  </select>
                </label>
                <div class="actions">
                  <button type="button" class="button" [disabled]="busy()" (click)="setActive(user, !user.active)">
                    {{ user.active ? 'Disable' : 'Enable' }}
                  </button>
                  <button type="button" class="button danger" [disabled]="busy()" (click)="remove(user)">Delete</button>
                </div>
              }
            </li>
          }
        </ul>
      }
    }

    <h2>Add a user</h2>
    <form class="form" [formGroup]="form" (ngSubmit)="add()">
      <label>Name <input type="text" formControlName="name" required maxlength="100" /></label>
      <label>Email <input type="email" formControlName="email" autocomplete="off" required /></label>
      <label>
        Password
        <input type="password" formControlName="password" autocomplete="new-password" required minlength="8" maxlength="128" />
      </label>
      <label>
        Role
        <select formControlName="role">
          @for (option of roles; track option[0]) {
            <option [value]="option[0]">{{ option[1] }}</option>
          }
        </select>
      </label>
      <button class="button primary" type="submit" [disabled]="busy()">Add user</button>
    </form>
  `,
})
export class AdminUsers implements OnInit {
  private readonly api = inject(Api);
  protected readonly auth = inject(Auth);
  protected readonly labels = ROLE_LABELS;
  protected readonly roles = Object.entries(ROLE_LABELS);
  protected readonly users = loader(() => this.api.users());
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
    role: 'candidate' as UserRole,
  });
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');

  ngOnInit(): void {
    this.users.load();
  }

  protected setRole(user: User, role: string): Promise<boolean> {
    return this.act(this.api.updateUser(user.id, { role: role as UserRole }), `Changed the role of ${user.name}.`);
  }

  protected setActive(user: User, active: boolean): Promise<boolean> {
    const done = `${active ? 'Enabled' : 'Disabled'} ${user.name}.`;
    return this.act(this.api.updateUser(user.id, { active }), done);
  }

  protected async remove(user: User): Promise<void> {
    if (window.confirm(`Delete the account of ${user.name}? This cannot be undone.`)) {
      await this.act(this.api.deleteUser(user.id), `Deleted ${user.name}.`);
    }
  }

  protected async add(): Promise<void> {
    if (this.form.invalid) {
      this.notice.set('');
      this.error.set('Fill in every field. The password needs at least 8 characters.');
      return;
    }

    const account = this.form.getRawValue();
    if (await this.act(this.api.createUser(account), `Added ${account.name}.`)) {
      this.form.reset();
    }
  }

  /** Runs one change, reports the outcome and reloads, since the list may be out of date. */
  private async act(change: Observable<unknown>, done: string): Promise<boolean> {
    this.busy.set(true);
    this.notice.set('');
    this.error.set('');
    try {
      await firstValueFrom(change, { defaultValue: undefined });
      this.notice.set(done);
      return true;
    } catch (error) {
      this.error.set(errorMessage(error));
      return false;
    } finally {
      this.busy.set(false);
      this.users.load();
    }
  }
}

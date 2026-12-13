import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/api';
import { Auth } from '../core/auth';

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <h1>Create an account</h1>
    <form class="form" [formGroup]="form" (ngSubmit)="submit()">
      <label>Name <input type="text" formControlName="name" autocomplete="name" required maxlength="100" /></label>
      <label>Email <input type="email" formControlName="email" autocomplete="email" required /></label>
      <label>
        Password
        <input type="password" formControlName="password" autocomplete="new-password" required minlength="8" />
      </label>
      <label>
        I am a
        <select formControlName="role">
          <option value="candidate">Candidate looking for work</option>
          <option value="recruiter">Recruiter hiring people</option>
        </select>
      </label>
      @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }
      <button class="button primary" type="submit" [disabled]="busy()">{{ busy() ? 'Creating…' : 'Register' }}</button>
    </form>
    <p>Already registered? <a routerLink="/login">Sign in</a></p>
  `,
})
export class Register {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    role: 'candidate' as 'candidate' | 'recruiter',
  });
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  async submit(): Promise<void> {
    if (this.form.invalid) {
      this.error.set('Fill in every field. The password needs at least 8 characters.');
      return;
    }

    this.busy.set(true);
    this.error.set('');
    try {
      const user = await this.auth.register(this.form.getRawValue());
      await this.router.navigateByUrl(this.auth.homeFor(user));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}

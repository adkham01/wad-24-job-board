import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { errorMessage } from '../core/api';
import { Auth } from '../core/auth';

/** Only same-site paths, so a crafted link cannot send people elsewhere. */
function safeNext(value: string | null): string | undefined {
  return value?.startsWith('/') && !value.startsWith('//') ? value : undefined;
}

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <h1>Sign in</h1>
    <form class="form" [formGroup]="form" (ngSubmit)="submit()">
      <label>Email <input type="email" formControlName="email" autocomplete="email" required /></label>
      <label>Password <input type="password" formControlName="password" autocomplete="current-password" required /></label>
      @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }
      <button class="button primary" type="submit" [disabled]="busy()">{{ busy() ? 'Signing in…' : 'Sign in' }}</button>
    </form>
    <p>No account? <a routerLink="/register">Register</a></p>
  `,
})
export class SignIn {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  async submit(): Promise<void> {
    if (this.form.invalid) {
      this.error.set('Enter your email and password.');
      return;
    }

    this.busy.set(true);
    this.error.set('');
    try {
      const { email, password } = this.form.getRawValue();
      const user = await this.auth.login(email, password);
      const next = safeNext(this.route.snapshot.queryParamMap.get('next'));
      await this.router.navigateByUrl(next ?? this.auth.homeFor(user));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}

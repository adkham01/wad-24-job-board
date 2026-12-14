import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Api } from './api';
import { Registration, User } from './models';

/** Who is signed in. The session itself lives in the server's HttpOnly cookie. */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private restored?: Promise<void>;

  readonly user = signal<User | undefined>(undefined);
  readonly isCandidate = computed(() => this.user()?.role === 'candidate');
  readonly isRecruiter = computed(() => this.user()?.role === 'recruiter');

  readonly isAdmin = computed(() => this.user()?.role === 'admin');

  /** Asks the server once whether the cookie holds a valid session. */
  restore(): Promise<void> {
    this.restored ??= firstValueFrom(this.api.me()).then(
      (user) => this.user.set(user),
      () => this.user.set(undefined), // 401 just means a visitor
    );

    return this.restored;
  }

  async login(email: string, password: string): Promise<User> {
    const user = await firstValueFrom(this.api.login(email, password));
    this.user.set(user);
    return user;
  }

  async register(registration: Registration): Promise<User> {
    const user = await firstValueFrom(this.api.register(registration));
    this.user.set(user);
    return user;
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.api.logout());
    } finally {
      this.user.set(undefined);
      await this.router.navigateByUrl('/');
    }
  }

  /** The page to show a signed-in person first. */
  homeFor(user: User): string {
    const home = { admin: '/admin/users', recruiter: '/recruiter/jobs', candidate: '/applications' };
    return home[user.role];
  }
}

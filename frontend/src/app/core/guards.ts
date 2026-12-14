import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth';
import { UserRole } from './models';

/** Lets in only the given roles. Visitors go to sign-in and come back afterwards. */
export function requireRole(...roles: UserRole[]): CanActivateFn {
  return async (_route, state) => {
    const auth = inject(Auth);
    const router = inject(Router);
    await auth.restore();

    const user = auth.user();
    if (!user) {
      return router.createUrlTree(['/login'], { queryParams: { next: state.url } });
    }

    return roles.includes(user.role) ? true : router.createUrlTree(['/forbidden']);
  };
}

/** Lets in anyone signed in. */
export const requireSignIn: CanActivateFn = async (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  await auth.restore();

  return auth.user() ? true : router.createUrlTree(['/login'], { queryParams: { next: state.url } });
};

/** Keeps signed-in people off the sign-in and register pages. */
export const visitorsOnly: CanActivateFn = async () => {
  const auth = inject(Auth);
  await auth.restore();
  const user = auth.user();

  return user ? inject(Router).createUrlTree([auth.homeFor(user)]) : true;
};

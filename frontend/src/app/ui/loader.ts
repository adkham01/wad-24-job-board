import { signal } from '@angular/core';
import { Observable } from 'rxjs';
import { errorMessage } from '../core/api';

export type LoadState<T> =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'loaded'; data: T };

/** Runs a request and exposes its progress as a signal for the template. */
export function loader<T>(source: () => Observable<T>) {
  const state = signal<LoadState<T>>({ kind: 'loading' });

  const load = (): void => {
    state.set({ kind: 'loading' });
    source().subscribe({
      next: (data) => state.set({ kind: 'loaded', data }),
      error: (error: unknown) => state.set({ kind: 'error', message: errorMessage(error) }),
    });
  };

  return { state, load };
}

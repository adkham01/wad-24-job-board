import { Component, input, output } from '@angular/core';

/** The loading, empty and error states every data page shares. */
@Component({
  selector: 'app-state',
  template: `
    @switch (kind()) {
      @case ('loading') {
        <p class="state" role="status">{{ message() || 'Loading…' }}</p>
      }
      @case ('empty') {
        <div class="state" role="status">
          <p>{{ message() }}</p>
          <ng-content />
        </div>
      }
      @case ('error') {
        <div class="state state-error" role="alert">
          <p>{{ message() }}</p>
          <button type="button" class="button" (click)="retry.emit()">Try again</button>
        </div>
      }
    }
  `,
})
export class State {
  readonly kind = input.required<'loading' | 'empty' | 'error'>();
  readonly message = input('');
  readonly retry = output();
}

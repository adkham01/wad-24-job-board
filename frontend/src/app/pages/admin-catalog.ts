import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import { CatalogEntry, CatalogKind } from '../core/models';
import { loader } from '../ui/loader';
import { State } from '../ui/state';

/** Administration of categories or skills; the route says which. */
@Component({
  imports: [State],
  template: `
    <h1>{{ kind() === 'skills' ? 'Skills' : 'Categories' }}</h1>
    <form class="form" (submit)="add($event, name)">
      <label>New {{ noun() }} <input #name type="text" required maxlength="60" /></label>
      <button class="button primary" type="submit" [disabled]="busy()">Add</button>
    </form>
    <p role="status">{{ notice() }}</p>
    @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }

    @let current = entries.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="entries.load()" /> }
      @case ('loaded') {
        @if (current.data.length === 0) {
          <app-state kind="empty" message="Nothing has been added yet." />
        } @else {
          <ul class="cards single">
            @for (entry of current.data; track entry.id) {
              <li class="card actions">
                <input #edit type="text" maxlength="60" [value]="entry.name" [attr.aria-label]="'Name of ' + entry.name" />
                <button type="button" class="button" [disabled]="busy()" (click)="rename(entry, edit.value)">Rename</button>
                <button type="button" class="button danger" [disabled]="busy()" (click)="remove(entry)">Delete</button>
              </li>
            }
          </ul>
        }
      }
    }
  `,
})
export class AdminCatalog {
  private readonly api = inject(Api);
  readonly kind = input.required<CatalogKind>();
  protected readonly noun = computed(() => (this.kind() === 'skills' ? 'skill' : 'category'));
  protected readonly entries = loader(() => this.api.catalog(this.kind()));
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');

  constructor() {
    // The router reuses this component when moving between the two pages.
    effect(() => {
      this.kind();
      untracked(() => {
        this.notice.set('');
        this.error.set('');
        this.entries.load();
      });
    });
  }

  protected async add(event: Event, field: HTMLInputElement): Promise<void> {
    event.preventDefault();
    const name = field.value.trim();
    if (!name) return this.reject();

    if (await this.act(this.api.addEntry(this.kind(), name), `Added “${name}”.`)) {
      field.value = '';
    }
  }

  protected async rename(entry: CatalogEntry, value: string): Promise<void> {
    const name = value.trim();
    if (!name) return this.reject();

    await this.act(this.api.renameEntry(this.kind(), entry.id, name), `Renamed to “${name}”.`);
  }

  protected async remove(entry: CatalogEntry): Promise<void> {
    if (window.confirm(`Delete “${entry.name}”?`)) {
      await this.act(this.api.deleteEntry(this.kind(), entry.id), `Deleted “${entry.name}”.`);
    }
  }

  private reject(): void {
    this.notice.set('');
    this.error.set('Enter a name.');
  }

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
      this.entries.load();
    }
  }
}

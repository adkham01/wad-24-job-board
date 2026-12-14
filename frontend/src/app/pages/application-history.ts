import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import { ApplicationDetail, STAGE_LABELS } from '../core/models';
import { loader } from '../ui/loader';
import { State } from '../ui/state';

/** Internal notes and the audit log of one application. Candidates never see this. */
@Component({
  selector: 'app-application-history',
  imports: [DatePipe, State],
  template: `
    @let current = detail.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Loading notes…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="detail.load()" /> }
      @case ('loaded') {
        <h3>Internal notes</h3>
        @for (note of current.data.notes; track note.id) {
          <p class="description">{{ note.text }}<br /><span class="muted">{{ note.author }}, {{ note.createdAt | date: 'medium' }}</span></p>
        } @empty {
          <p class="muted">No notes yet.</p>
        }
        <form class="form wide" (submit)="$event.preventDefault(); add(field)">
          <label>New note <textarea #field rows="3" required maxlength="2000"></textarea></label>
          @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }
          <div class="actions"><button type="submit" class="button" [disabled]="busy()">Add note</button></div>
        </form>

        <h3>History</h3>
        <ol>
          @for (event of current.data.history; track event.id) {
            <li>{{ describe(event) }} <span class="muted">{{ event.actor }}, {{ event.createdAt | date: 'medium' }}</span></li>
          }
        </ol>
      }
    }
  `,
})
export class ApplicationHistory implements OnInit {
  private readonly api = inject(Api);
  readonly applicationId = input.required<number>();
  protected readonly detail = loader(() => this.api.applicationDetail(this.applicationId()));
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  ngOnInit(): void {
    this.detail.load();
  }

  protected describe({ action, fromStage, toStage }: ApplicationDetail['history'][number]): string {
    switch (action) {
      case 'applied':
        return 'Applied';
      case 'note_added':
        return 'Note added';
      case 'withdrawn':
        return 'Withdrawn';
      case 'stage_changed':
        return `${STAGE_LABELS[fromStage!]} → ${STAGE_LABELS[toStage!]}`;
    }
  }

  protected async add(field: HTMLTextAreaElement): Promise<void> {
    const text = field.value.trim();
    if (!text) {
      this.error.set('Write the note first.');
      return;
    }

    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.addNote(this.applicationId(), text));
      this.detail.load();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}

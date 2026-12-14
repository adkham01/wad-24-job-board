import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { Api, errorMessage } from '../core/api';
import { STAGE_LABELS } from '../core/models';
import { State } from '../ui/state';
import { loader } from '../ui/loader';

/** A candidate's part of a job page: the form, or how their application stands. */
@Component({
  selector: 'app-apply-form',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, State],
  template: `
    @let current = application.state();
    @switch (current.kind) {
      @case ('loading') { <app-state kind="loading" message="Checking your applications…" /> }
      @case ('error') { <app-state kind="error" [message]="current.message" (retry)="application.load()" /> }
      @case ('loaded') {
        @if (current.data; as sent) {
          <p role="status">
            You applied on {{ sent.createdAt | date: 'mediumDate' }}.
            <span class="badge">{{ sent.withdrawnAt ? 'Withdrawn' : labels[sent.stage] }}</span>
          </p>
          <p><a routerLink="/applications">See all my applications</a></p>
        } @else if (!open()) {
          <p class="muted">This job no longer accepts applications.</p>
        } @else {
          <form class="form wide" (submit)="$event.preventDefault(); submit()">
            <label>
              Cover letter
              <textarea [formControl]="coverLetter" rows="8" required maxlength="5000"></textarea>
            </label>
            @if (error(); as message) { <p class="field-error" role="alert">{{ message }}</p> }
            <div class="actions">
              <button class="button primary" type="submit" [disabled]="busy()">
                {{ busy() ? 'Sending…' : 'Send application' }}
              </button>
              <span class="muted">Your name and email are included.</span>
            </div>
          </form>
        }
      }
    }
  `,
})
export class ApplyForm implements OnInit {
  private readonly api = inject(Api);
  readonly jobId = input.required<number>();
  /** Whether the job still accepts applications. */
  readonly open = input(true);
  protected readonly application = loader(() =>
    this.api.myApplications().pipe(map((all) => all.find((a) => a.jobId === this.jobId()))),
  );
  protected readonly coverLetter = new FormControl('', { nonNullable: true });
  protected readonly labels = STAGE_LABELS;
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  ngOnInit(): void {
    this.application.load();
  }

  async submit(): Promise<void> {
    if (!this.coverLetter.value.trim()) {
      this.error.set('Write a cover letter before sending.');
      return;
    }

    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.apply(this.jobId(), this.coverLetter.value));
      this.application.load();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}

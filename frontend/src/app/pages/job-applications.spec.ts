import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { JobApplications } from './job-applications';

function setup(stage: string) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(JobApplications);
  fixture.componentRef.setInput('id', '3');
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/jobs/3').flush({ job: { id: 3, title: 'Engineer' } });
  http.expectOne('/api/jobs/3/applications').flush({
    applications: [{ id: 8, stage, withdrawnAt: null, candidate: { name: 'Cam', email: 'c@example.com' }, skillMatch: { matched: 1, required: 2, percent: 50 } }],
  });
  fixture.detectChanges();

  // The stage buttons, without the one that opens notes and history.
  const buttons = () => [...page.querySelectorAll<HTMLButtonElement>('.actions button')];
  const labels = () => buttons().map((b) => b.textContent?.trim());
  const click = (label: string) => buttons().find((b) => b.textContent?.trim() === label)!.click();

  return { page, http, labels, click };
}

describe('Applications review page', () => {
  it('offers only the permitted next stages', () => {
    const { labels, click, http } = setup('new');

    expect(labels()).toEqual(['Start screening', 'Reject']);
    click('Start screening');
    const request = http.expectOne({ method: 'PATCH', url: '/api/applications/8' });
    expect(request.request.body).toEqual({ stage: 'screening' });
  });

  it('asks before a final decision', () => {
    const { click, http } = setup('offer');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    click('Mark as hired');
    http.verify();

    confirm.mockReturnValue(true);
    click('Mark as hired');
    http.expectOne({ method: 'PATCH', url: '/api/applications/8' });
    confirm.mockRestore();
  });

  it('offers nothing once decided', () => {
    expect(setup('rejected').labels()).toEqual([]);
  });

  it('shows the skill match, and adds a note', async () => {
    const { page, http } = setup('new');
    expect(page.textContent).toContain('50%');

    [...page.querySelectorAll('button')].find((b) => b.textContent?.includes('Notes and history'))!.click();
    TestBed.tick();
    http.expectOne('/api/applications/8').flush({ notes: [], history: [] });
    TestBed.tick();

    const field = page.querySelector('textarea')!;
    field.value = 'Strong CV';
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne({ method: 'POST', url: '/api/applications/8/notes' });
    expect(request.request.body).toEqual({ text: 'Strong CV' });
  });
});

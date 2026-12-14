import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ApplyForm } from './apply-form';

const sent = { id: 1, jobId: 3, stage: 'screening', withdrawnAt: null, createdAt: '2026-12-01T10:00:00.000Z' };

function setup(applications: unknown[]) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(ApplyForm);
  fixture.componentRef.setInput('jobId', 3);
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/applications').flush({ applications });
  fixture.detectChanges();

  return { fixture, page, http };
}

describe('Apply form', () => {
  it('shows the status instead of the form after applying', () => {
    const { page } = setup([sent]);

    expect(page.textContent).toContain('Screening');
    expect(page.querySelector('form')).toBeNull();
  });

  it('requires a cover letter', async () => {
    const { fixture, page, http } = setup([]);

    await fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(page.querySelector('[role="alert"]')?.textContent).toContain('cover letter');
    http.verify();
  });

  it('sends the application, then shows its status', async () => {
    const { fixture, page, http } = setup([]);
    const field = page.querySelector('textarea')!;
    field.value = 'Hello';
    field.dispatchEvent(new Event('input'));

    page.querySelector('button')!.click();
    const request = http.expectOne({ method: 'POST', url: '/api/jobs/3/applications' });
    expect(request.request.body).toEqual({ coverLetter: 'Hello' });
    request.flush({ application: sent });
    await fixture.whenStable();

    http.expectOne('/api/applications').flush({ applications: [sent] });
    fixture.detectChanges();
    expect(page.textContent).toContain('You applied on');
  });
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Jobs } from './jobs';

function setup() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(Jobs);
  fixture.detectChanges();
  return { fixture, page: fixture.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
}

describe('Jobs page', () => {
  it('shows a loading state, then the jobs', () => {
    const { fixture, page, http } = setup();
    expect(page.textContent).toContain('Loading jobs');

    http.expectOne('/api/jobs').flush({
      jobs: [{ id: 3, title: 'Engineer', company: 'Acme', location: 'Oslo', workplace: 'remote', employmentType: 'full_time', salaryMin: null, salaryMax: null }],
    });
    fixture.detectChanges();

    expect(page.textContent).toContain('Engineer');
    expect(page.textContent).toContain('Remote');
  });

  it('shows an empty state', () => {
    const { fixture, page, http } = setup();
    http.expectOne('/api/jobs').flush({ jobs: [] });
    fixture.detectChanges();

    expect(page.textContent).toContain('No jobs match');
  });

  it('shows the server error and retries', () => {
    const { fixture, page, http } = setup();
    http.expectOne('/api/jobs').flush({ error: 'Invalid request' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(page.querySelector('[role="alert"]')?.textContent).toContain('Invalid request');
    page.querySelector<HTMLButtonElement>('[role="alert"] button')?.click();
    http.expectOne('/api/jobs').flush({ jobs: [] });
  });
});

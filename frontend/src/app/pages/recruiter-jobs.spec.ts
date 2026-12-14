import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RecruiterJobs } from './recruiter-jobs';

const draft = { id: 5, title: 'Engineer', company: 'Acme', location: 'Oslo', status: 'draft', deadline: '2999-01-01' };

function setup() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(RecruiterJobs);
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/recruiter/jobs').flush({ jobs: [draft] });
  fixture.detectChanges();

  const click = (label: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!.click();

  return { fixture, page, http, click };
}

describe('My postings page', () => {
  it('publishes a draft, then reloads the list', async () => {
    const { fixture, page, http, click } = setup();

    click('Publish');
    const request = http.expectOne({ method: 'PATCH', url: '/api/jobs/5' });
    expect(request.request.body).toEqual({ status: 'published' });
    request.flush({ job: { ...draft, status: 'published' } });
    await fixture.whenStable();

    http.expectOne('/api/recruiter/jobs').flush({ jobs: [{ ...draft, status: 'published' }] });
    fixture.detectChanges();
    expect(page.textContent).toContain('Published “Engineer”.');
    expect(page.textContent).toContain('Close');
  });

  it('deletes a posting only after confirmation', () => {
    const { http, click } = setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    click('Delete');
    http.verify();

    confirm.mockReturnValue(true);
    click('Delete');
    http.expectOne({ method: 'DELETE', url: '/api/jobs/5' });
    confirm.mockRestore();
  });

  it('filters by status', () => {
    const { page, http } = setup();
    const select = page.querySelector('select')!;
    select.value = 'closed';
    select.dispatchEvent(new Event('change'));

    http.expectOne('/api/recruiter/jobs?status=closed');
  });
});

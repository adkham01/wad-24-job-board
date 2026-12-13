import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { JobApplications } from './job-applications';

function setup(status: string) {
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
    applications: [{ id: 8, status, candidate: { name: 'Cam', email: 'c@example.com' } }],
  });
  fixture.detectChanges();

  const buttons = () => [...page.querySelectorAll('button')];
  const labels = () => buttons().map((b) => b.textContent?.trim());
  const click = (label: string) => buttons().find((b) => b.textContent?.trim() === label)!.click();

  return { page, http, labels, click };
}

describe('Applications review page', () => {
  it('offers only the permitted next statuses', () => {
    const { labels, click, http } = setup('submitted');

    expect(labels()).toEqual(['Start review', 'Reject']);
    click('Start review');
    const request = http.expectOne({ method: 'PATCH', url: '/api/applications/8' });
    expect(request.request.body).toEqual({ status: 'in_review' });
  });

  it('asks before a final decision', () => {
    const { click, http } = setup('interview');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    click('Accept');
    http.verify();

    confirm.mockReturnValue(true);
    click('Accept');
    http.expectOne({ method: 'PATCH', url: '/api/applications/8' });
    confirm.mockRestore();
  });

  it('offers nothing once decided', () => {
    expect(setup('rejected').labels()).toEqual([]);
  });
});

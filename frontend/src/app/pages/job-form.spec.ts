import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Auth } from '../core/auth';
import { JobForm } from './job-form';

const posting = {
  id: 5,
  recruiterId: 1,
  title: 'Engineer',
  company: 'Acme',
  location: 'Oslo',
  workplace: 'remote',
  employmentType: 'contract',
  description: 'Build things.',
  salaryMin: null,
  salaryMax: 90000,
  categoryId: 2,
  deadline: '2999-01-01',
  skills: [{ id: 4, name: 'SQL' }],
  status: 'published',
};

function setup(id?: string) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  TestBed.inject(Auth).user.set({
    id: 1, email: 'r@example.com', name: 'Rae', role: 'recruiter', active: true, createdAt: '',
  });
  const fixture = TestBed.createComponent(JobForm);
  fixture.componentRef.setInput('id', id);
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/categories').flush({ categories: [{ id: 2, name: 'IT' }] });
  http.expectOne('/api/skills').flush({ skills: [{ id: 4, name: 'SQL' }] });
  fixture.detectChanges();

  const type = (name: string, value: string) => {
    const field = page.querySelector<HTMLInputElement>(`[formControlName="${name}"]`)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };

  return { fixture, page, http, type };
}

describe('Job form', () => {
  it('explains what is missing without calling the server', async () => {
    const { fixture, page, http, type } = setup();
    type('title', '   ');

    await fixture.componentInstance.save();
    fixture.detectChanges();

    expect(page.querySelector('[role="alert"]')?.textContent).toContain('Fill in');
    http.verify();
  });

  it('creates a draft', () => {
    const { fixture, page, http, type } = setup();
    for (const name of ['title', 'company', 'location', 'description']) type(name, 'x');
    type('deadline', '2999-01-01');
    const category = page.querySelector<HTMLSelectElement>('[formControlName="categoryId"]')!;
    category.selectedIndex = 1;
    category.dispatchEvent(new Event('change'));

    void fixture.componentInstance.save();

    const request = http.expectOne({ method: 'POST', url: '/api/jobs' });
    expect(request.request.body).toMatchObject({ title: 'x', status: 'draft', salaryMin: null, categoryId: 2, skillIds: [] });
  });

  it('fills in the posting and saves changes without touching its status', () => {
    const { fixture, page, http } = setup('5');
    http.expectOne('/api/jobs/5').flush({ job: posting });
    fixture.detectChanges();

    expect(page.textContent).toContain('Save changes');
    void fixture.componentInstance.save();

    const request = http.expectOne({ method: 'PATCH', url: '/api/jobs/5' });
    expect(request.request.body).toMatchObject({ title: 'Engineer', salaryMax: 90000, categoryId: 2, skillIds: [4] });
    expect(request.request.body).not.toHaveProperty('status');
  });

  it("does not offer another recruiter's posting for editing", () => {
    const { fixture, page, http } = setup('5');
    http.expectOne('/api/jobs/5').flush({ job: { ...posting, recruiterId: 2 } });
    fixture.detectChanges();

    expect(page.textContent).toContain('only edit your own');
    expect(page.querySelector('form')).toBeNull();
  });
});

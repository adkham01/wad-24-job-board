import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('renders the project heading and checks the backend health endpoint', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const request = TestBed.inject(HttpTestingController).expectOne('/api/health');

    expect(compiled.querySelector('h1')?.textContent).toContain('Job Board');
    request.flush({ status: 'ok' });
    fixture.detectChanges();
    expect(compiled.querySelector('[role="status"]')?.textContent).toContain('API is available');

    TestBed.inject(HttpTestingController).verify();
  });
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { Auth } from './core/auth';
import { routes } from './app.routes';

describe('App shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
  });

  it('shows sign-in links to visitors and a skip link', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('.skip-link')).not.toBeNull();
    expect(page.textContent).toContain('Sign in');
    expect(page.textContent).not.toContain('My postings');
  });

  it('shows recruiter navigation once signed in', () => {
    const fixture = TestBed.createComponent(App);
    TestBed.inject(Auth).user.set({
      id: 1, email: 'r@example.com', name: 'Rae', role: 'recruiter', active: true, createdAt: '',
    });
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.textContent).toContain('My postings');
    expect(page.textContent).toContain('Sign out');
    TestBed.inject(HttpTestingController).verify();
  });
});

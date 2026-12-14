import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Profile } from './profile';

describe('Profile', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('ticks the saved skills and saves a new selection', async () => {
    const fixture = TestBed.createComponent(Profile);
    fixture.detectChanges();
    http.expectOne('/api/skills').flush({ skills: [{ id: 1, name: 'SQL' }, { id: 2, name: 'Angular' }] });
    http.expectOne('/api/auth/me/skills').flush({ skills: [{ id: 1, name: 'SQL' }] });
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const boxes = page.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect([...boxes].map((box) => box.checked)).toEqual([true, false]);

    boxes[1].click();
    [...page.querySelectorAll('button')].find((button) => button.textContent?.includes('Save skills'))!.click();
    const save = http.expectOne({ method: 'PUT', url: '/api/auth/me/skills' });
    expect(save.request.body).toEqual({ skillIds: [1, 2] });
    save.flush({ skills: [] });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.textContent).toContain('Skills saved.');
    http.verify();
  });
});

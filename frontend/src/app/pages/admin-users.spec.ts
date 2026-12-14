import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Auth } from '../core/auth';
import { User } from '../core/models';
import { AdminUsers } from './admin-users';

const user = (id: number, name: string, role: User['role']): User => ({
  id, name, role, email: `${name}@example.com`, active: true, createdAt: '',
});

describe('Users administration', () => {
  it('offers no access changes for your own account and disables another', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(Auth).user.set(user(1, 'Ada', 'admin'));

    const fixture = TestBed.createComponent(AdminUsers);
    fixture.detectChanges();
    http.expectOne('/api/admin/users').flush({ users: [user(1, 'Ada', 'admin'), user(2, 'Cara', 'candidate')] });
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const disable = [...page.querySelectorAll('button')].filter((button) => button.textContent?.includes('Disable'));
    expect(disable.length).toBe(1);

    disable[0].click();
    const change = http.expectOne({ method: 'PATCH', url: '/api/admin/users/2' });
    expect(change.request.body).toEqual({ active: false });
    change.flush({ user: user(2, 'Cara', 'candidate') });
    await fixture.whenStable();
    http.expectOne('/api/admin/users').flush({ users: [] });
    http.verify();
  });
});

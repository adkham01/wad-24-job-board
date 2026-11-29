import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';

type HealthStatus = 'checking' | 'available' | 'unavailable';

@Component({
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly health = signal<HealthStatus>('checking');

  ngOnInit(): void {
    this.http.get<{ status: string }>('/api/health').subscribe({
      next: (response) => {
        this.health.set(response.status === 'ok' ? 'available' : 'unavailable');
      },
      error: () => this.health.set('unavailable'),
    });
  }
}

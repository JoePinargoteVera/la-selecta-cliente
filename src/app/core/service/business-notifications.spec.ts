import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BusinessNotificationsService } from './business-notifications';

describe('BusinessNotificationsService', () => {
  it('uses the server unread total beyond the preview page', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(BusinessNotificationsService);
    const http = TestBed.inject(HttpTestingController);
    service.refreshPreview().subscribe();
    const request = http.expectOne((req) => req.url.endsWith('/business-notifications')
      && req.params.get('per_page') === '5');
    request.flush({ data: {
      items: [{ id: 'n1', event: 'low_stock', title: 'Stock', body: 'Bajo', show_in_system: true,
        browser_push: false, read_at: null, created_at: '2026-09-24T10:00:00Z' }],
      unread_count: 37, total: 60, current_page: 1, last_page: 12,
    } });
    expect(service.items().length).toBe(1);
    expect(service.unreadCount()).toBe(37);

    service.read(service.items()[0]).subscribe();
    http.expectOne((req) => req.url.endsWith('/business-notifications/n1/read')).flush({ data: null });
    expect(service.unreadCount()).toBe(36);
    http.verify();
  });
});

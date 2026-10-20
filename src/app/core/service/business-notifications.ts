import { API_TRANSPORT } from '../http/api-client';

import { inject, Injectable, signal } from '@angular/core';
import { map, Observable } from 'rxjs';
import { APP_API } from '../constants/app.constants';
import { ApiResponse } from '../http/api-response.model';

export interface BusinessNotification {
  id: string;
  event: string;
  title: string;
  body: string;
  show_in_system: boolean;
  browser_push: boolean;
  read_at: string | null;
  created_at: string;
}

export interface BusinessNotificationPage {
  items: BusinessNotification[];
  unread_count: number;
  total: number;
  current_page: number;
  last_page: number;
}

@Injectable({ providedIn: 'root' })
export class BusinessNotificationsService {
  private readonly http = inject(API_TRANSPORT);
  private readonly endpoint = `/business-notifications`;
  readonly items = signal<BusinessNotification[]>([]);
  readonly unreadCount = signal(0);

  list(page = 1, perPage = 20): Observable<BusinessNotificationPage> {
    return this.http.get<ApiResponse<BusinessNotificationPage>>(this.endpoint, {
      params: { page, per_page: perPage },
    }).pipe(map((response) => response.data));
  }

  refreshPreview(): Observable<BusinessNotificationPage> {
    return this.list(1, 5).pipe(map((page) => {
      this.items.set(page.items);
      this.unreadCount.set(page.unread_count);
      return page;
    }));
  }

  read(item: BusinessNotification): Observable<unknown> {
    return this.http.post(`${this.endpoint}/${item.id}/read`, {}).pipe(map((response) => {
      if (!item.read_at) {
        this.items.update((rows) => rows.map((row) => row.id === item.id ? { ...row, read_at: new Date().toISOString() } : row));
        this.unreadCount.update((count) => Math.max(0, count - 1));
      }
      return response;
    }));
  }
}

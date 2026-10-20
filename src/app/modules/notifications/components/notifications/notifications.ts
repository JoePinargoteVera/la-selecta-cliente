import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BusinessNotification, BusinessNotificationsService } from '../../../../core/service/business-notifications';
import { WebPushService } from '../../../../core/service/web-push';

@Component({
  selector: 'app-notifications',
  imports: [AppIcon, DatePipe],
  templateUrl: './notifications.html',
  styleUrl: './notifications.css',
})
export class Notifications implements OnInit {
  private readonly notices = inject(BusinessNotificationsService);
  private readonly webPush = inject(WebPushService);
  private readonly destroyRef = inject(DestroyRef);
  readonly items = signal<BusinessNotification[]>([]);
  readonly unreadCount = this.notices.unreadCount;
  readonly page = signal(1);
  readonly lastPage = signal(1);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly pushBusy = signal(false);
  readonly pushError = signal('');
  readonly pushSubscribed = signal(false);
  readonly pushConfigured = signal(false);
  readonly pushChecking = signal(true);
  readonly pushSupported = typeof window !== 'undefined' && 'serviceWorker' in navigator
    && 'PushManager' in window && 'Notification' in window;
  readonly pushPermission = signal(this.pushSupported ? Notification.permission : 'unsupported');

  ngOnInit(): void {
    this.load(1);
    if (this.pushSupported) {
      void Promise.all([this.webPush.publicKey(), this.webPush.isSubscribed()])
        .then(([key, subscribed]) => {
          this.pushConfigured.set(!!key);
          this.pushSubscribed.set(subscribed);
        })
        .catch(() => this.pushError.set('No se pudo comprobar la configuración de avisos push.'))
        .finally(() => this.pushChecking.set(false));
    } else {
      this.pushChecking.set(false);
    }
  }

  load(page: number): void {
    if (this.loading() || page < 1 || page > this.lastPage()) return;
    this.loading.set(true);
    this.error.set('');
    this.notices.list(page, 20).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.page.set(result.current_page);
        this.lastPage.set(result.last_page);
        this.total.set(result.total);
        this.unreadCount.set(result.unread_count);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('No se pudieron cargar las notificaciones. Intenta actualizar.');
        this.loading.set(false);
      },
    });
  }

  markRead(item: BusinessNotification): void {
    if (item.read_at) return;
    this.notices.read(item).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.items.update((rows) => rows.map((row) =>
        row.id === item.id ? { ...row, read_at: new Date().toISOString() } : row)),
      error: () => this.error.set('No se pudo marcar la notificación como leída. Inténtalo de nuevo.'),
    });
  }

  async togglePush(): Promise<void> {
    if (this.pushBusy()) return;
    this.pushBusy.set(true);
    this.pushError.set('');
    try {
      if (this.pushSubscribed()) {
        await this.webPush.unsubscribe();
        this.pushSubscribed.set(false);
      } else {
        await this.webPush.subscribe();
        this.pushPermission.set(Notification.permission);
        this.pushSubscribed.set(true);
      }
    } catch (error) {
      this.pushPermission.set(Notification.permission);
      this.pushError.set(error instanceof Error ? error.message : 'No se pudo cambiar la suscripción push.');
    } finally {
      this.pushBusy.set(false);
    }
  }
}

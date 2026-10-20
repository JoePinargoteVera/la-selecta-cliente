import { AppIcon } from '../../shared/components/app-icon/app-icon';
import { Component, computed, DestroyRef, HostListener, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Theme, ThemeMode } from '../../core/service/theme';
import { Auth } from '../../modules/auth/service/auth';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { EMPTY, catchError, filter, finalize, map, startWith, switchMap, timer } from 'rxjs';
import { NavigationShell } from '../../core/service/navigation-shell';
import { FocusTrapDirective } from '../../shared/directives/focus-trap.directive';
import { BusinessNotification, BusinessNotificationsService } from '../../core/service/business-notifications';
import { WebPushService } from '../../core/service/web-push';
import { NavigationRegistry } from '../../core/service/navigation-registry';
import { DatePipe } from '@angular/common';

@Component({
  selector: 'app-topbar',
  imports: [AppIcon, FocusTrapDirective, DatePipe, RouterLink],
  templateUrl: './topbar.html',
  styleUrl: './topbar.css',
})
export class Topbar {
  protected readonly theme = inject(Theme);
  private auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notificationsService = inject(BusinessNotificationsService);
  private readonly webPush = inject(WebPushService);
  private router = inject(Router);
  protected readonly navigationShell = inject(NavigationShell);
  protected readonly currentUser = this.auth.currentUser;
  protected readonly logoutConfirmationOpen = signal(false);
  protected readonly isLoggingOut = signal(false);
  protected readonly notificationsOpen = signal(false);
  protected readonly notifications = this.notificationsService.items;
  protected readonly unreadNotifications = this.notificationsService.unreadCount;
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );
  private readonly navigation = inject(NavigationRegistry);
  protected readonly sectionLabel = computed(() => this.navigation.labelFor(this.currentUrl()));
  protected readonly themeIcon = computed(() => {
    const mode = this.theme.mode();

    if (mode === 'system') {
      return 'computer';
    }

    return mode === 'dark' ? 'dark_mode' : 'light_mode';
  });

  constructor() {
    this.notificationsService.items.set([]);
    this.notificationsService.unreadCount.set(0);
    timer(0, 30000).pipe(
      switchMap(() => this.notificationsService.refreshPreview().pipe(catchError(() => EMPTY))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  @HostListener('document:click', ['$event'])
  protected closeNotificationsOnOutsideClick(event: MouseEvent): void {
    if (!this.notificationsOpen()) return;
    const target = event.target;
    if (target instanceof Element && target.closest('.topbar-notification-button, .topbar-notifications')) return;
    this.notificationsOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  protected closeNotificationsOnEscape(): void {
    this.notificationsOpen.set(false);
  }

  protected markNotificationRead(item: BusinessNotification): void {
    this.notificationsService.read(item)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  protected setThemeMode(mode: string): void {
    if (mode === 'light' || mode === 'dark' || mode === 'system') {
      this.theme.setMode(mode);
    }
  }

  protected cycleTheme(): void {
    this.theme.toggle();
  }

  protected themeModeLabel(): string {
    const labels: Record<ThemeMode, string> = {
      dark: 'oscuro',
      light: 'claro',
      system: 'sistema',
    };

    return labels[this.theme.mode()];
  }

  protected requestLogout(): void {
    this.logoutConfirmationOpen.set(true);
  }

  protected logout(): void {
    this.requestLogout();
  }

  protected cancelLogout(): void {
    if (!this.isLoggingOut()) this.logoutConfirmationOpen.set(false);
  }

  protected async confirmLogout(): Promise<void> {
    if (this.isLoggingOut()) return;
    this.isLoggingOut.set(true);
    await this.webPush.unsubscribe().catch(() => undefined);
    this.auth
      .logout()
      .pipe(
        catchError((error) => {
          console.warn('No se pudo cerrar sesion en el backend, se cerrara localmente.', error);
          return EMPTY;
        }),
        finalize(() => {
          this.isLoggingOut.set(false);
          this.logoutConfirmationOpen.set(false);
          this.notificationsService.items.set([]);
          this.notificationsService.unreadCount.set(0);
          this.auth.clear();
          void this.router.navigate(['/login']);
        }),
      )
      .subscribe();
  }


}

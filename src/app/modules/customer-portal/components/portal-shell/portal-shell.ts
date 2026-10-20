import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CustomerPortalService } from '../../services/customer-portal';
import { CustomerQuoteStore } from '../../services/customer-quote.store';
import { Theme } from '../../../../core/service/theme';
import { FocusTrapDirective } from '../../../../shared/directives/focus-trap.directive';

@Component({
  selector: 'app-portal-shell',
  imports: [AppIcon, RouterOutlet, RouterLink, RouterLinkActive, FocusTrapDirective],
  templateUrl: './portal-shell.html',
  styleUrl: './portal-shell.css',
})
export class PortalShell {
  private readonly portal = inject(CustomerPortalService);
  private readonly router = inject(Router);
  readonly quote = inject(CustomerQuoteStore);
  readonly customer = this.portal.session.currentCustomer;
  readonly theme = inject(Theme);
  readonly mobileMenuOpen = signal(false);
  readonly logoutConfirmationOpen = signal(false);
  readonly isLoggingOut = signal(false);
  readonly themeIcon = computed(() =>
    this.theme.mode() === 'dark'
      ? 'dark_mode'
      : this.theme.mode() === 'light'
        ? 'light_mode'
        : 'computer',
  );
  readonly navigation = [
    { path: '/portal/dashboard', icon: 'space_dashboard', label: 'Resumen' },
    { path: '/portal/documents', icon: 'receipt_long', label: 'Comprobantes' },
    { path: '/portal/payments', icon: 'payments', label: 'Pagos' },
    { path: '/portal/catalog', icon: 'inventory_2', label: 'Catálogo' },
    { path: '/portal/quote', icon: 'request_quote', label: 'Cotización' },
  ] as const;
  cycleTheme(): void {
    this.theme.toggle();
  }
  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((value) => !value);
  }
  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }
  logout(): void {
    this.logoutConfirmationOpen.set(true);
  }
  cancelLogout(): void {
    if (!this.isLoggingOut()) this.logoutConfirmationOpen.set(false);
  }
  async confirmLogout(): Promise<void> {
    if (this.isLoggingOut()) return;
    this.isLoggingOut.set(true);
    try {
      await firstValueFrom(this.portal.logout());
    } catch {
      /* cierre local garantizado */
    }
    this.portal.clearSession();
    this.quote.clear();
    this.isLoggingOut.set(false);
    this.logoutConfirmationOpen.set(false);
    await this.router.navigate(['/portal']);
  }
}

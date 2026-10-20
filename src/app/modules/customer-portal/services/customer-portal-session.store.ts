import { computed, Injectable, signal } from '@angular/core';
import { STORAGE_KEYS } from '../../../core/constants/app.constants';
import { PortalAccessResponse, PortalCustomer } from '../models/customer-portal.models';

@Injectable({ providedIn: 'root' })
export class CustomerPortalSessionStore {
  readonly currentCustomer = signal<PortalCustomer | null>(this.readCustomer());
  readonly isAuthenticated = signal(false);
  readonly isLoggedIn = computed(() => this.isAuthenticated());

  apply(response: PortalAccessResponse): void {
    localStorage.setItem(STORAGE_KEYS.CUSTOMER_PORTAL_CUSTOMER, JSON.stringify(response.customer));
    this.currentCustomer.set(response.customer);
    this.isAuthenticated.set(true);
  }

  setCustomer(customer: PortalCustomer): void {
    localStorage.setItem(STORAGE_KEYS.CUSTOMER_PORTAL_CUSTOMER, JSON.stringify(customer));
    this.currentCustomer.set(customer);
    this.isAuthenticated.set(true);
  }

  clear(): void {
    localStorage.removeItem(STORAGE_KEYS.CUSTOMER_PORTAL_CUSTOMER);
    this.currentCustomer.set(null);
    this.isAuthenticated.set(false);
  }

  private readCustomer(): PortalCustomer | null {
    const value = localStorage.getItem(STORAGE_KEYS.CUSTOMER_PORTAL_CUSTOMER);
    if (!value) return null;
    try {
      return JSON.parse(value) as PortalCustomer;
    } catch {
      return null;
    }
  }
}

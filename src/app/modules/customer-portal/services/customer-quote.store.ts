import { Injectable, computed, signal } from '@angular/core';
import { QuoteItem } from '../models/customer-portal.models';

const KEY = 'customer_portal_quote_v1';

@Injectable({ providedIn: 'root' })
export class CustomerQuoteStore {
  readonly items = signal<QuoteItem[]>(this.restore());
  readonly count = computed(() => this.items().length);
  add(productId: string): void {
    const current = this.items();
    const existing = current.find((item) => item.productId === productId);
    this.commit(
      existing
        ? current.map((item) =>
            item.productId === productId
              ? { ...item, quantity: String(Number(item.quantity) + 1) }
              : item,
          )
        : [...current, { productId, quantity: '1' }],
    );
  }
  update(productId: string, quantity: string): void {
    this.commit(
      this.items().map((item) => (item.productId === productId ? { ...item, quantity } : item)),
    );
  }
  remove(productId: string): void {
    this.commit(this.items().filter((item) => item.productId !== productId));
  }
  clear(): void {
    sessionStorage.removeItem(KEY);
    this.items.set([]);
  }
  private commit(items: QuoteItem[]): void {
    this.items.set(items);
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items }),
    );
  }
  private restore(): QuoteItem[] {
    try {
      const value = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
      return value.version === 1 && Array.isArray(value.items) ? value.items : [];
    } catch {
      return [];
    }
  }
}

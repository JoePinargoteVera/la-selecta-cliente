import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, of, switchMap, timer } from 'rxjs';
import { QuotePreview } from '../../models/customer-portal.models';
import { CustomerPortalService } from '../../services/customer-portal';
import { CustomerQuoteStore } from '../../services/customer-quote.store';
import { calculateLiveQuote, validQuoteQuantity } from './portal-quote-calculation';
@Component({
  selector: 'app-portal-quote',
  imports: [AppIcon, CurrencyPipe, FormsModule, RouterLink],
  templateUrl: './portal-quote.html',
  styleUrls: ['../portal-workspace.css', './portal-quote.css'],
})
export class PortalQuote implements OnInit {
  private readonly api = inject(CustomerPortalService);
  readonly store = inject(CustomerQuoteStore);
  readonly preview = signal<QuotePreview | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly validQuantities = computed(() => this.store.items().every((item) => validQuoteQuantity(item.quantity)));
  readonly livePreview = computed(() => {
    const preview = this.preview();
    return preview && this.validQuantities() ? calculateLiveQuote(preview, this.store.items()) : preview;
  });
  private readonly updates = new Subject<{ items: ReturnType<CustomerQuoteStore['items']>; delay: number }>();

  constructor() {
    this.updates.pipe(
      switchMap(({ items, delay }) => items.length ? timer(delay).pipe(
        switchMap(() => this.api.quotePreview(items)),
        catchError(() => {
          this.error.set('No se pudo actualizar la cotización. Cambia la cantidad para reintentar.');
          return of(null);
        }),
      ) : of(null)),
      takeUntilDestroyed(),
    ).subscribe((result) => {
      if (result) {
        this.preview.set(result);
        this.error.set('');
      }
      this.loading.set(false);
    });
  }

  ngOnInit() {
    this.calculate(0);
  }
  calculate(delay = 80) {
    if (!this.store.count()) {
      this.preview.set(null);
      this.loading.set(false);
      this.updates.next({ items: [], delay: 0 });
      return;
    }
    if (!this.validQuantities()) {
      this.loading.set(false);
      this.updates.next({ items: [], delay: 0 });
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.updates.next({ items: this.store.items(), delay });
  }
  quantityFor(id: string): string {
    return this.store.items().find((item) => item.productId === id)?.quantity ?? '';
  }
  change(id: string, value: string | number | null) {
    this.store.update(id, value == null ? '' : String(value));
    this.calculate();
  }
  remove(id: string) {
    this.store.remove(id);
    this.calculate();
  }
}

import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface ProcurementTotalsValue {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

@Component({
  selector: 'app-procurement-totals',
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="totals" aria-label="Totales de la compra" aria-live="polite">
      <span
        >Subtotal <b>{{ value().subtotal | currency: 'USD' : 'symbol' : '1.2-2' }}</b></span
      >
      <span
        >Descuento <b>{{ value().discount | currency: 'USD' : 'symbol' : '1.2-2' }}</b></span
      >
      <span
        >IVA <b>{{ value().tax | currency: 'USD' : 'symbol' : '1.2-2' }}</b></span
      >
      <span class="grand-total"
        >Total <b>{{ value().total | currency: 'USD' : 'symbol' : '1.2-2' }}</b></span
      >
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .totals {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1rem;
    }
    span {
      color: var(--on-surface-variant);
      font-size: 0.8rem;
    }
    b {
      margin-inline-start: 0.25rem;
      color: var(--on-surface);
      font-variant-numeric: tabular-nums;
    }
    .grand-total {
      color: var(--primary);
      font-weight: 800;
    }
  `,
})
export class ProcurementTotals {
  readonly value = input.required<ProcurementTotalsValue>();
}

import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Product } from '../../../products/models/product.models';

@Component({
  selector: 'app-invoice-product-result',
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      [id]="'invoice-product-option-' + optionIndex()"
      role="option"
      [attr.aria-selected]="active()"
      [disabled]="disabled()"
      (focus)="focused.emit(optionIndex())"
      (click)="selected.emit(product())"
      class="invoice-search-option"
    >
      <p class="invoice-product-result-p">{{ product().name }}</p>
      <p class="invoice-product-result-p-2">
        {{ product().sku || 'Sin SKU' }} ·
        {{ product().price || 0 | currency: 'USD' : 'symbol' : '1.2-2' }} ·
        {{ product().base_unit?.symbol || 'und' }}
      </p>
      <p class="invoice-product-result-p-3">{{ stockLabel() }}</p>
    </button>
  `,
  styles: `
    :host {
      display: block;
    }
    .invoice-search-option {
      display: block;
      width: 100%;
      min-height: 3.35rem;
      border: 0;
      border-bottom: 1px solid var(--table-divider);
      background: transparent;
      padding: 0.65rem 0.8rem;
      color: var(--on-surface);
      text-align: left;
      transition: background-color 150ms ease;
    }
    .invoice-search-option:hover,
    .invoice-search-option:focus-visible {
      background: var(--surface-container-low);
      outline: 0.18rem solid var(--primary);
      outline-offset: -0.18rem;
    }
    .invoice-search-option:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }
    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class InvoiceProductResult {
  readonly product = input.required<Product>();
  readonly optionIndex = input.required<number>();
  readonly stockLabel = input.required<string>();
  readonly active = input(false);
  readonly disabled = input(false);
  readonly selected = output<Product>();
  readonly focused = output<number>();
}

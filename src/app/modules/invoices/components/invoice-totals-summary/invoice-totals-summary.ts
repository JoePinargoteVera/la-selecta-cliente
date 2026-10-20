import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { InvoiceTotals } from '../invoice-new/invoice-new';

@Component({
  selector: 'app-invoice-totals-summary',
  imports: [AppIcon, CurrencyPipe],
  templateUrl: './invoice-totals-summary.html',
  styleUrl: './invoice-totals-summary.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoiceTotalsSummary {
  readonly totals = input.required<InvoiceTotals>();
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly verified = input(false);
  readonly online = input(true);
  readonly retry = output<void>();
}

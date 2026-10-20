import { AppIcon } from '../app-icon/app-icon';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type KpiTrend = 'up' | 'down' | 'flat' | 'neutral';
export type KpiTone = 'default' | 'positive' | 'warning' | 'danger';

@Component({
  selector: 'app-kpi-card',
  imports: [AppIcon, DecimalPipe],
  templateUrl: './kpi-card.html',
  styleUrl: './kpi-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': "'kpi-card kpi-card--' + tone()",
    '[attr.title]': 'tooltip() || null',
  },
})
export class KpiCard {
  readonly title = input.required<string>();
  readonly value = input<string | number | null>(null);
  readonly unit = input('');
  readonly currency = input('');
  readonly comparison = input('');
  readonly percentage = input<number | null>(null);
  readonly trend = input<KpiTrend>('neutral');
  readonly icon = input('');
  readonly tooltip = input('');
  readonly tone = input<KpiTone>('default');
  readonly loading = input(false);
  readonly error = input<string | null>('');
  readonly empty = input(false);

  readonly formattedValue = computed(() => {
    const value = this.value();
    if (value === null || value === '') {
      return '—';
    }

    if (typeof value === 'number' && this.currency()) {
      return new Intl.NumberFormat('es-EC', {
        style: 'currency',
        currency: this.currency(),
        minimumFractionDigits: 2,
      }).format(value);
    }

    if (typeof value === 'number') {
      return new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 }).format(value);
    }

    return value;
  });

  readonly trendIcon = computed(() => {
    switch (this.trend()) {
      case 'up':
        return 'trending_up';
      case 'down':
        return 'trending_down';
      case 'flat':
        return 'trending_flat';
      default:
        return '';
    }
  });
}

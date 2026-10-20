import { AppIcon } from '../app-icon/app-icon';
import { Component, computed, input } from '@angular/core';

export interface SalesLinePoint {
  date: string;
  endDate?: string;
  sales: number;
  collected: number;
}

@Component({
  selector: 'app-sales-line-chart',
  imports: [AppIcon],
  templateUrl: './sales-line-chart.html',
  styleUrl: './sales-line-chart.css',
})
export class SalesLineChart {
  readonly points = input.required<SalesLinePoint[]>();
  readonly title = input('Evolución de ventas y cobros');
  readonly primaryLabel = input('Vendido');
  readonly secondaryLabel = input<string | null>('Cobrado');
  readonly middleDate = computed(() => this.points()[Math.floor(this.points().length / 2)]?.date ?? '');
  readonly chart = computed(() => {
    const points = this.points();
    const values = points.flatMap(point => this.secondaryLabel() ? [point.sales, point.collected] : [point.sales]);
    const minimum = Math.min(0, ...values);
    const maximum = Math.max(0, ...values);
    const span = Math.max(1, maximum - minimum);
    const x = (index: number) => 42 + index * 534 / Math.max(1, points.length - 1);
    const y = (value: number) => 178 - (value - minimum) * 150 / span;
    const path = (key: 'sales' | 'collected') => points.map((point, index) =>
      `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point[key]).toFixed(1)}`,
    ).join(' ');
    return {
      sales: path('sales'), collected: path('collected'),
      zero: y(0), minimum, maximum,
      markers: points.map((point, index) => ({
        x: x(index), salesY: y(point.sales), collectedY: y(point.collected), ...point,
      })),
    };
  });

  money(value: number): string {
    return new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
  }

  dateLabel(date: string): string {
    return new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: 'short', timeZone: 'UTC' })
      .format(new Date(`${date}T12:00:00Z`));
  }
}

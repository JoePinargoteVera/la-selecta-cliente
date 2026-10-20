import { AppIcon } from '../app-icon/app-icon';
import { Component, computed, input } from '@angular/core';

export interface CategoryPieItem { name: string; value: number; }

const COLORS = ['var(--primary)', 'var(--tertiary)', 'var(--secondary)', 'var(--error)', 'var(--outline)', 'var(--on-surface-variant)'];

@Component({
  selector: 'app-category-pie-chart',
  imports: [AppIcon],
  templateUrl: './category-pie-chart.html',
  styleUrl: './category-pie-chart.css',
})
export class CategoryPieChart {
  readonly items = input.required<CategoryPieItem[]>();
  readonly title = input('Distribución por categoría');
  readonly distribution = computed(() => {
    const rows = this.items().filter(item => item.value > 0).sort((a, b) => b.value - a.value);
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    const top = rows.slice(0, 5);
    const other = rows.slice(5).reduce((sum, row) => sum + row.value, 0);
    if (other > 0) top.push({ name: 'Otras categorías', value: other });
    let progress = 0;
    const segments = top.map((row, index) => {
      const start = progress;
      progress += row.value / total * 100;
      return { ...row, percentage: row.value / total * 100, color: COLORS[index], start, end: progress };
    });
    return {
      total,
      segments,
      gradient: segments.length ? `conic-gradient(${segments.map(row => `${row.color} ${row.start}% ${row.end}%`).join(', ')})` : '',
      excluded: this.items().filter(item => item.value < 0).length,
    };
  });

  money(value: number): string {
    return new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(value);
  }

  percent(value: number): string {
    return new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 }).format(value) + '%';
  }
}

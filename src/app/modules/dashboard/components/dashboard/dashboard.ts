import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import { filtersForPreset } from '../../../reports/models/reporting-period';
import { ReportMetric } from '../../../reports/models/reporting.models';
import { Reporting } from '../../../reports/services/reporting';
import { SalesLineChart } from '../../../../shared/components/sales-line-chart/sales-line-chart';
import { CategoryPieChart } from '../../../../shared/components/category-pie-chart/category-pie-chart';

@Component({
  selector: 'app-dashboard',
  imports: [
    AppIcon,
    PaginateTableDirective,
    RouterLink,
    DatePipe,
    SalesLineChart,
    CategoryPieChart,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly reporting = inject(Reporting);

  readonly report = this.reporting.dashboard;
  readonly isLoading = this.reporting.isLoading;
  readonly error = this.reporting.error;
  readonly filters = this.reporting.filterModel;
  readonly canCreateInvoice = computed(() => this.auth.hasPermission(PERMISSIONS.POS_USE));
  readonly operationMetrics = computed(() => {
    const operation = this.report()?.operation;
    return operation ? [operation.sales, operation.count, operation.refunds] : [];
  });
  readonly revenueMetrics = computed(() => {
    const summary = this.report()?.summary;
    return summary
      ? [summary.sales, summary.collected, summary.sales_count, summary.average_ticket].filter(
          (metric): metric is ReportMetric => !!metric,
        )
      : [];
  });
  readonly resultMetrics = computed(() => {
    const summary = this.report()?.summary;
    return summary
      ? [
          summary.gross_profit,
          summary.expenses,
          summary.operating_result,
          summary.new_customers,
          summary.returns,
        ].filter((metric): metric is ReportMetric => !!metric)
      : [];
  });
  readonly billingMetricGroups = computed(() => {
    const metrics = [...this.revenueMetrics(), ...this.resultMetrics()];
    // The first three metrics share their layout tracks with the POS summary.
    return [metrics.slice(0, 3), metrics.slice(3)];
  });
  readonly chartMaximum = computed(() => {
    const points = this.report()?.series ?? [];
    return Math.max(
      1,
      ...points.flatMap((point) => [point.sales, point.collected, point.expenses]),
    );
  });
  readonly hasChartMovements = computed(() =>
    (this.report()?.series ?? []).some(
      (point) => point.sales !== 0 || point.collected !== 0 || point.expenses !== 0,
    ),
  );
  readonly trendSeries = computed(() => {
    const points = this.report()?.chart_data?.series ?? [];
    const groupSize = Math.max(1, Math.ceil(points.length / 10));
    const groups = [];
    for (let index = 0; index < points.length; index += groupSize) {
      const period = points.slice(index, index + groupSize);
      groups.push({
        date: period[0].date,
        endDate: period[period.length - 1].date,
        sales: period.reduce((total, point) => total + point.sales, 0),
        collected: period.reduce((total, point) => total + point.collected, 0),
      });
    }
    return groups;
  });
  readonly salesPieItems = computed(() =>
    (this.report()?.chart_data?.sales_by_category ?? []).map((row) => ({
      name: row.name,
      value: row.revenue ?? 0,
    })),
  );

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.reporting
      .loadDashboard(filtersForPreset(this.filters(), 'today'))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  comparisonWidth(value: number, previous: number): number {
    return Math.max(0, (value / Math.max(1, Math.abs(value), Math.abs(previous))) * 100);
  }

  barHeight(value: number): number {
    return Math.max(value > 0 ? 4 : 0, Math.round((value / this.chartMaximum()) * 100));
  }

  metricValue(metric: ReportMetric): string {
    if (metric.unit === 'percent') {
      return `${this.number(metric.value)}%`;
    }
    if (metric.unit === 'count') {
      return this.number(metric.value, 0);
    }

    return this.money(metric.value);
  }

  comparison(metric: ReportMetric): string {
    if (metric.value === 0 && metric.previous === 0) {
      return 'Sin movimiento en ambos períodos';
    }
    if (metric.change_percent === null) {
      return metric.value === 0
        ? 'Sin movimiento en ambos períodos'
        : 'Nuevo frente al período anterior';
    }
    const sign = metric.change_percent > 0 ? '+' : '';

    return `${sign}${this.number(metric.change_percent)}% frente a ayer`;
  }

  kindLabel(metric: ReportMetric): string {
    return metric.kind === 'financial'
      ? 'Financiera'
      : metric.kind === 'operational'
        ? 'Operativa'
        : 'Estimación gerencial';
  }

  money(value: number): string {
    return new Intl.NumberFormat('es-EC', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(value);
  }

  number(value: number, digits = 1): string {
    return new Intl.NumberFormat('es-EC', { maximumFractionDigits: digits }).format(value);
  }

  methodLabel(method: string): string {
    return (
      (
        {
          cash: 'Efectivo',
          transfer: 'Transferencia',
          card: 'Tarjeta',
          credit_card: 'Tarjeta de crédito',
          debit_card: 'Tarjeta de débito',
          check: 'Cheque',
          customer_credit: 'Saldo a favor',
        } as Record<string, string>
      )[method] ?? method
    );
  }
}

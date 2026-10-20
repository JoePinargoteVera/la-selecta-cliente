import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, Injector, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounce, EMPTY, filter, finalize, of, switchMap, tap, timer } from 'rxjs';
import { FormField, form, max, min, required } from '@angular/forms/signals';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { ActivatedRoute, Router } from '@angular/router';
import { Auth } from '../../../auth/service/auth';
import { filtersForPreset, PERIOD_PRESETS, PeriodPreset } from '../../models/reporting-period';
import { ReportFilters, ReportMetric, ReportView } from '../../models/reporting.models';
import { Reporting } from '../../services/reporting';
import { NgSelectComponent } from '@ng-select/ng-select';
import { SalesLineChart } from '../../../../shared/components/sales-line-chart/sales-line-chart';
import { CategoryPieChart } from '../../../../shared/components/category-pie-chart/category-pie-chart';

type ExportFormat = 'pdf' | 'xlsx';

interface PreparedExport {
  file: File;
  format: ExportFormat;
}

@Component({
  selector: 'app-report',
  imports: [
    AppIcon,
    PaginateTableDirective,
    DatePipe,
    FormField,
    NgSelectComponent,
    SalesLineChart,
    CategoryPieChart,
  ],
  templateUrl: './report.html',
  styleUrl: './report.css',
})
export class Report implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly reporting = inject(Reporting);
  private readonly auth = inject(Auth);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly refreshVersion = signal(0);
  private readonly loadedFilters = signal<ReportFilters | null>(null);
  readonly isExporting = signal(false);
  readonly preparedExport = signal<PreparedExport | null>(null);
  private readonly queryFilters = computed(() => {
    this.refreshVersion();
    return { ...this.filters() };
  });

  readonly report = this.reporting.analytics;
  readonly isLoading = this.reporting.isLoading;
  readonly error = this.reporting.error;
  readonly filters = this.reporting.filterModel;
  readonly presets = PERIOD_PRESETS.filter(({ value }) =>
    ['today', 'week', 'month', 'quarter', 'year'].includes(value),
  );
  readonly views: ReadonlyArray<{ value: ReportView; label: string; icon: string }> = [
    { value: 'sales', label: 'Ventas', icon: 'point_of_sale' },
    { value: 'products', label: 'Productos', icon: 'inventory_2' },
    { value: 'customers', label: 'Clientes', icon: 'groups' },
    { value: 'suppliers', label: 'Compras y proveedores', icon: 'local_shipping' },
    { value: 'expenses', label: 'Gastos', icon: 'receipt_long' },
    { value: 'profitability', label: 'Rentabilidad', icon: 'query_stats' },
    { value: 'payments', label: 'Pagos', icon: 'payments' },
    { value: 'taxes', label: 'Impuestos', icon: 'percent' },
    { value: 'team', label: 'Usuarios y operación', icon: 'manage_accounts' },
  ];
  readonly viewDescriptions: Record<ReportView, string> = {
    sales: 'Facturación, cobros y evolución',
    products: 'Cantidad, ingresos y margen histórico',
    customers: 'Compras, frecuencia y cartera',
    suppliers: 'Compras y obligaciones',
    expenses: 'Histórico, categorías y proveedores',
    profitability: 'Ingreso, costo y margen',
    payments: 'Cobros por cliente y método',
    taxes: 'Base imponible y tarifas',
    team: 'Ventas e incidencias operativas',
  };
  readonly viewTitles: Record<ReportView, string> = {
    sales: 'Ventas',
    products: 'Productos',
    customers: 'Clientes',
    suppliers: 'Compras y proveedores',
    expenses: 'Gastos',
    profitability: 'Rentabilidad',
    payments: 'Pagos',
    taxes: 'Impuestos',
    team: 'Usuarios y operación',
  };
  readonly activeView = signal<ReportView>('sales');
  readonly viewDimensions: Readonly<Record<ReportView, ReadonlyArray<keyof ReportFilters>>> = {
    sales: [
      'product_id',
      'product_category_id',
      'customer_id',
      'user_id',
      'warehouse_id',
      'payment_method',
    ],
    products: ['product_id', 'product_category_id', 'customer_id', 'user_id', 'warehouse_id'],
    customers: ['customer_id', 'inactive_days'],
    suppliers: ['supplier_id', 'product_id', 'product_category_id', 'warehouse_id'],
    expenses: ['supplier_id', 'expense_category_id', 'user_id'],
    profitability: ['product_id', 'product_category_id', 'warehouse_id'],
    payments: ['customer_id', 'user_id', 'payment_method'],
    taxes: ['product_id', 'product_category_id', 'customer_id', 'user_id', 'warehouse_id'],
    team: ['product_id', 'product_category_id', 'customer_id', 'user_id'],
  };
  readonly paymentMethodOptions = computed(() =>
    (this.report()?.filter_options.payment_methods ?? []).map((method) => ({
      id: method,
      name: this.methodLabel(method),
    })),
  );
  readonly detailTable = computed(() => {
    const report = this.report();
    const details = report?.details;
    const view = this.activeView();
    if (view === 'payments')
      return {
        title: 'Cobros netos por cliente y método',
        note: 'Según la fecha del pago, menos reversos. Incluye anticipos recibidos; no representa exclusivamente facturas del período. Producto y categoría no atribuyen cobros a líneas de una venta.',
        columns: ['Cliente', 'Método de pago', 'Cobrado neto'],
        rows: (details?.customer_payments ?? []).map((row) => [
          row.customer,
          this.methodLabel(row.method),
          this.money(row.amount),
        ]),
      };
    if (view === 'taxes')
      return {
        title: 'Impuestos por tarifa',
        note: 'Base e impuesto registrados en comprobantes autorizados, descontando notas de crédito. No sustituye la declaración tributaria.',
        columns: ['Tarifa', 'Base imponible', 'Impuesto'],
        rows: (details?.taxes ?? []).map((row) => [
          this.number(Number(row.rate), 4) + '%',
          this.money(row.base),
          this.money(row.amount),
        ]),
      };
    if (view === 'products' && this.filters().product_id)
      return {
        title: 'Historial de precio y costo de venta',
        note: 'Promedios ponderados diarios sin impuestos y después de descuentos. Costos congelados al vender; no es un historial de cambios del catálogo. Excluye notas de crédito.',
        columns: ['Fecha', 'Cantidad', 'Precio medio', 'Costo unitario', 'Margen unitario'],
        rows: (details?.product_history ?? []).map((row) => [
          row.date,
          this.number(row.units, 6),
          this.money(row.price),
          this.money(row.unit_cost),
          this.money(row.price - row.unit_cost),
        ]),
      };
    if (view === 'expenses')
      return this.filters().supplier_id
        ? {
            title: 'Histórico de gastos del proveedor',
            note: 'Gastos devengados no anulados, según fecha del gasto. Las compras de inventario se consultan en Proveedores.',
            columns: ['Fecha', 'Proveedor', 'Descripción', 'Categoría', 'Gasto'],
            rows: (details?.expense_history ?? []).map((row) => [
              row.date,
              row.supplier,
              row.description,
              row.category,
              this.money(row.amount),
            ]),
          }
        : {
            title: 'Gastos por proveedor',
            note: 'Agrupa gastos operativos. No incluye compras de inventario.',
            columns: ['Proveedor', 'Gastos', 'Número de registros', 'Promedio'],
            rows: (details?.expenses_by_supplier ?? []).map((row) => [
              row.name,
              this.money(row.amount),
              this.number(row.count, 0),
              this.money(row.count ? row.amount / row.count : 0),
            ]),
          };
    if (view === 'team')
      return {
        title: 'Ventas por usuario emisor',
        note: 'Ventas autorizadas netas de notas de crédito. El filtro de usuario en cobros corresponde a quien registró el pago, que puede ser distinto del emisor.',
        columns: ['Usuario', 'Ventas realizadas', 'Facturación neta'],
        rows: (report?.rankings.sales_by_user ?? []).map((row) => [
          row.name,
          this.number(row.sales_count ?? 0, 0),
          this.money(row.revenue ?? 0),
        ]),
      };
    return null;
  });
  readonly activeDimensions = computed(() => {
    const filters = this.filters();
    const options = this.report()?.filter_options;
    const find = (collection: { id: string; name: string }[] | undefined, id: string) =>
      collection?.find((item) => item.id === id)?.name ?? id;
    const active: Array<{ key: keyof ReportFilters; label: string }> = [];
    if (filters.product_id)
      active.push({
        key: 'product_id',
        label: `Producto: ${find(options?.products, filters.product_id)}`,
      });
    if (filters.product_category_id)
      active.push({
        key: 'product_category_id',
        label: `Categoría: ${find(options?.product_categories, filters.product_category_id)}`,
      });
    if (filters.customer_id)
      active.push({
        key: 'customer_id',
        label: `Cliente: ${find(options?.customers, filters.customer_id)}`,
      });
    if (filters.supplier_id)
      active.push({
        key: 'supplier_id',
        label: `Proveedor: ${find(options?.suppliers, filters.supplier_id)}`,
      });
    if (filters.expense_category_id)
      active.push({
        key: 'expense_category_id',
        label: `Categoría de gasto: ${find(options?.expense_categories, filters.expense_category_id)}`,
      });
    if (filters.user_id)
      active.push({ key: 'user_id', label: `Usuario: ${find(options?.users, filters.user_id)}` });
    if (filters.warehouse_id)
      active.push({
        key: 'warehouse_id',
        label: `Almacén: ${find(options?.warehouses, filters.warehouse_id)}`,
      });
    if (filters.payment_method)
      active.push({
        key: 'payment_method',
        label: `Método: ${this.methodLabel(filters.payment_method)}`,
      });
    return active;
  });

  clearDimension(key: keyof ReportFilters): void {
    this.filters.update((filters) => ({ ...filters, [key]: null }));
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
  readonly filterForm = form(
    this.filters,
    (schema) => {
      required(schema.from);
      required(schema.to);
      min(schema.inactive_days, 1);
      max(schema.inactive_days, 3650);
    },
    { injector: this.injector },
  );
  readonly headlineMetrics = computed(() => {
    const summary = this.report()?.summary;
    if (!summary) return [];
    const view = this.activeView();
    const metrics =
      view === 'payments'
        ? [summary.collected]
        : view === 'taxes'
          ? [summary.tax, summary.sales, summary.returns]
          : view === 'products' || view === 'profitability'
            ? [
                summary.net_revenue,
                summary.cogs,
                summary.gross_profit,
                summary.gross_margin_percent,
              ]
            : view === 'team' || view === 'customers'
              ? [summary.sales, summary.sales_count, summary.average_ticket]
              : view === 'expenses'
                ? [summary.expenses]
                : view === 'suppliers'
                  ? []
                  : [
                      summary.sales,
                      summary.collected,
                      summary.gross_profit,
                      summary.operating_result,
                    ];
    return metrics.filter((metric): metric is ReportMetric => !!metric);
  });
  readonly chartSeries = computed(() => {
    const points = this.report()?.series ?? [];
    const groupSize = Math.max(1, Math.ceil(points.length / 12));
    const groups = [];
    for (let index = 0; index < points.length; index += groupSize) {
      const period = points.slice(index, index + groupSize);
      const first = period[0];
      const last = period[period.length - 1];
      groups.push({
        date: first.date,
        endDate: last.date,
        label: new Intl.DateTimeFormat('es-EC', {
          day: '2-digit',
          month: 'short',
          timeZone: 'UTC',
        }).format(new Date(`${first.date}T12:00:00Z`)),
        sales: period.reduce((total, point) => total + point.sales, 0),
        collected: period.reduce((total, point) => total + point.collected, 0),
        expenses: period.reduce((total, point) => total + point.expenses, 0),
        net_revenue: period.reduce((total, point) => total + point.net_revenue, 0),
        cogs: period.reduce((total, point) => total + point.cogs, 0),
      });
    }
    return groups;
  });
  readonly chartGrouping = computed(() => {
    const count = this.report()?.series.length ?? 0;
    return count > 12
      ? `Importes acumulados en intervalos de hasta ${Math.ceil(count / 12)} días.`
      : 'Importes por día.';
  });
  readonly chartMaximum = computed(() => {
    const points = this.chartSeries();
    return Math.max(
      1,
      ...points.flatMap((point) => [point.sales, point.collected, point.expenses]),
    );
  });
  readonly chartTicks = computed(() =>
    [1, 0.75, 0.5, 0.25, 0].map((fraction) => this.compactMoney(this.chartMaximum() * fraction)),
  );
  readonly salesPieItems = computed(() =>
    (this.report()?.rankings.sales_by_category ?? []).map((row) => ({
      name: row.name,
      value: row.revenue ?? 0,
    })),
  );
  readonly expensePieItems = computed(() =>
    (this.report()?.rankings.expense_categories ?? []).map((row) => ({
      name: row.name,
      value: row.amount ?? 0,
    })),
  );
  readonly paymentPieItems = computed(() => {
    const methods = new Map<string, number>();
    for (const row of this.report()?.details?.customer_payments ?? []) {
      methods.set(row.method, (methods.get(row.method) ?? 0) + row.amount);
    }
    return Array.from(methods, ([method, value]) => ({ name: this.methodLabel(method), value }));
  });
  readonly expenseLineSeries = computed(() =>
    this.chartSeries().map((point) => ({
      date: point.date,
      endDate: point.endDate,
      sales: point.expenses,
      collected: 0,
    })),
  );
  readonly paymentLineSeries = computed(() =>
    this.chartSeries().map((point) => ({
      date: point.date,
      endDate: point.endDate,
      sales: point.collected,
      collected: 0,
    })),
  );
  readonly profitabilityLineSeries = computed(() =>
    this.chartSeries().map((point) => ({
      date: point.date,
      endDate: point.endDate,
      sales: point.net_revenue,
      collected: point.cogs,
    })),
  );
  readonly productPriceSeries = computed(() => {
    if (!this.filters().product_id) return [];
    const history = this.report()?.details?.product_history ?? [];
    const groupSize = Math.max(1, Math.ceil(history.length / 12));
    const groups = [];
    for (let index = 0; index < history.length; index += groupSize) {
      const period = history.slice(index, index + groupSize);
      const units = period.reduce((total, point) => total + point.units, 0);
      const divisor = units || period.length;
      groups.push({
        date: period[0].date,
        endDate: period[period.length - 1].date,
        sales:
          period.reduce((total, point) => total + point.price * (units ? point.units : 1), 0) /
          divisor,
        collected:
          period.reduce((total, point) => total + point.unit_cost * (units ? point.units : 1), 0) /
          divisor,
      });
    }
    return groups;
  });
  readonly hasChartMovements = computed(() =>
    (this.report()?.series ?? []).some(
      (point) => point.sales !== 0 || point.collected !== 0 || point.expenses !== 0,
    ),
  );
  readonly canExport = computed(() => this.auth.hasPermission(PERMISSIONS.REPORTS_EXPORT));
  readonly canPrepareExport = computed(() => {
    const current = this.filters();
    const loaded = this.loadedFilters();
    return (
      this.canExport() &&
      !!this.report() &&
      !this.isLoading() &&
      !this.isExporting() &&
      !this.error() &&
      !this.filterForm().invalid() &&
      current.from <= current.to &&
      !!loaded &&
      Object.keys({ ...loaded, ...current }).every(
        (key) =>
          (loaded[key as keyof ReportFilters] ?? '') ===
          (current[key as keyof ReportFilters] ?? ''),
      )
    );
  });

  compactMoney(value: number): string {
    return new Intl.NumberFormat('es-EC', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value);
  }

  ngOnInit(): void {
    let firstRequest = true;
    const params = this.route.snapshot.queryParamMap;
    const requestedView = params.get('view') as ReportView | null;
    if (requestedView && this.views.some((view) => view.value === requestedView))
      this.activeView.set(requestedView);
    this.filters.update((current) => ({
      ...current,
      ...Object.fromEntries(
        [
          'from',
          'to',
          'comparison',
          'product_id',
          'product_category_id',
          'expense_category_id',
          'customer_id',
          'supplier_id',
          'user_id',
          'warehouse_id',
          'payment_method',
        ].flatMap((key) => (params.has(key) ? [[key, params.get(key)]] : [])),
      ),
      inactive_days: params.has('inactive_days')
        ? Number(params.get('inactive_days'))
        : current.inactive_days,
    }));
    toObservable(this.queryFilters, { injector: this.injector })
      .pipe(
        filter(
          (filters) =>
            !!filters.from &&
            !!filters.to &&
            filters.from <= filters.to &&
            filters.inactive_days >= 1,
        ),
        debounce(() => {
          if (firstRequest) {
            firstRequest = false;
            return of(0);
          }
          return timer(220);
        }),
        switchMap((filters) => {
          this.syncUrl(filters);
          return this.reporting.loadAnalytics(filters).pipe(
            tap(() => this.loadedFilters.set({ ...filters })),
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.refreshVersion.update((value) => value + 1);
  }

  applyPreset(preset: PeriodPreset): void {
    const current = this.filters();
    const candidate = filtersForPreset(current, preset);
    // El período y la comparación son controles independientes. Elegir un
    // preset nunca activa ni desactiva la comparación por sí solo.
    this.filters.set({ ...candidate, comparison: current.comparison });
  }

  setComparison(comparison: ReportFilters['comparison']): void {
    this.filters.update((filters) => ({ ...filters, comparison }));
  }

  comparisonEnabled(): boolean {
    return !!this.filters().comparison;
  }

  setComparisonEnabled(enabled: boolean): void {
    this.filters.update((filters) => ({
      ...filters,
      comparison: enabled ? 'previous' : undefined,
    }));
  }

  selectView(view: ReportView): void {
    const dimensions: Array<keyof ReportFilters> = [
      'product_id',
      'product_category_id',
      'expense_category_id',
      'customer_id',
      'supplier_id',
      'user_id',
      'warehouse_id',
      'payment_method',
    ];
    this.filters.update(
      (current) =>
        Object.fromEntries(
          Object.entries(current).map(([key, value]) =>
            dimensions.includes(key as keyof ReportFilters) &&
            !this.viewDimensions[view].includes(key as keyof ReportFilters)
              ? [key, null]
              : [key, value],
          ),
        ) as unknown as ReportFilters,
    );
    this.activeView.set(view);
    this.syncUrl(this.filters());
  }

  allowsFilter(key: keyof ReportFilters): boolean {
    return this.viewDimensions[this.activeView()].includes(key);
  }

  isPresetActive(preset: PeriodPreset): boolean {
    const active = this.filters();
    const candidate = filtersForPreset(active, preset);

    return active.from === candidate.from && active.to === candidate.to;
  }

  moveTab(event: KeyboardEvent, current: ReportView): void {
    const currentIndex = this.views.findIndex((view) => view.value === current);
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? this.views.length - 1
          : event.key === 'ArrowRight' || event.key === 'ArrowDown'
            ? (currentIndex + 1) % this.views.length
            : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
              ? (currentIndex - 1 + this.views.length) % this.views.length
              : currentIndex;

    if (nextIndex === currentIndex && !['Home', 'End'].includes(event.key)) {
      return;
    }

    event.preventDefault();
    this.selectView(this.views[nextIndex].value);
    const tabs = (
      event.currentTarget as HTMLElement
    ).parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.item(nextIndex).focus();
  }

  clearDimensions(): void {
    const filters = this.filters();
    this.filters.set({
      ...filters,
      product_id: null,
      product_category_id: null,
      expense_category_id: null,
      customer_id: null,
      supplier_id: null,
      user_id: null,
      warehouse_id: null,
      payment_method: null,
    });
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
      return metric.value === 0 ? 'Sin movimiento comparable' : 'Nuevo frente al período anterior';
    }
    const sign = metric.change_percent > 0 ? '+' : '';

    return `${sign}${this.number(metric.change_percent)}% vs período anterior`;
  }

  kindLabel(metric: ReportMetric): string {
    return metric.kind === 'financial'
      ? 'Financiera'
      : metric.kind === 'operational'
        ? 'Operativa'
        : 'Estimación gerencial';
  }

  barHeight(value: number): number {
    return Math.max(value > 0 ? 4 : 0, Math.round((value / this.chartMaximum()) * 100));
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

  prepareExport(format: ExportFormat): void {
    if (!this.canPrepareExport()) {
      return;
    }
    this.isExporting.set(true);
    this.preparedExport.set(null);
    const view = this.activeView();
    const filters = { ...this.filters() };
    const filename = `reporte-${view}-${filters.from}-${filters.to}.${format}`;
    const mimeType =
      format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    this.reporting
      .export(format, view, filters)
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: (contents) => {
          const file = new File([contents], filename, { type: mimeType });
          this.preparedExport.set({ file, format });
          /*
        return;
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: `Reporte de ${this.viewTitles[this.activeView()]}` });
            return;
          } catch {
            // La cancelación o una plataforma sin soporte conserva la descarga como alternativa.
          }
        }
        const url = URL.createObjectURL(file);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
        */
        },
      });
  }

  async sharePreparedExport(): Promise<void> {
    const prepared = this.preparedExport();
    if (!prepared || !navigator.canShare?.({ files: [prepared.file] })) {
      this.downloadPreparedExport();
      return;
    }

    try {
      await navigator.share({
        files: [prepared.file],
        title: `Reporte de ${this.viewTitles[this.activeView()]}`,
      });
      this.closeExportMenu();
    } catch {
      // Mantiene el menú disponible si el usuario cierra el selector nativo.
    }
  }

  downloadPreparedExport(): void {
    const prepared = this.preparedExport();
    if (!prepared) return;
    const url = URL.createObjectURL(prepared.file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = prepared.file.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url));
    this.closeExportMenu();
  }

  closeExportMenu(): void {
    this.preparedExport.set(null);
  }

  private syncUrl(filters: ReportFilters): void {
    const queryParams = Object.fromEntries(
      Object.entries({ view: this.activeView(), ...filters }).filter(
        ([, value]) => value !== '' && value !== null && value !== undefined,
      ),
    );
    void this.router.navigate([], { relativeTo: this.route, queryParams, replaceUrl: true });
  }
}

import { AnalyticsReport } from '../models/reporting.models';

export function reportFixture(): AnalyticsReport {
  const metric = (label: string, value: number) => ({
    label,
    value,
    previous: 10,
    change_percent: 10,
    trend: 'up' as const,
    kind: 'financial' as const,
    unit: 'currency' as const,
    currency: 'USD',
    help: label,
  });

  return {
    meta: {
      currency: 'USD',
      timezone: 'America/Guayaquil',
      period: { from: '2026-08-01', to: '2026-08-21', days: 21 },
      previous_period: { from: '2026-07-11', to: '2026-07-31', days: 21 },
      generated_at: '2026-08-21T00:00:00-05:00',
      filters: {},
      scope_notes: { product_and_category: 'Productos.', payment_method: 'Pagos.' },
    },
    summary: {
      sales: metric('Vendido', 138),
      collected: metric('Cobrado', 100),
      receivables: metric('Por cobrar', 121),
      expenses: metric('Gastos', 30),
      payables: metric('Por pagar', 100),
      net_revenue: metric('Ingreso neto', 120),
      cogs: metric('Costo de ventas', 68),
      gross_profit: metric('Margen bruto', 52),
      operating_result: metric('Resultado operativo estimado', 22),
      gross_margin_percent: { ...metric('Margen porcentual', 60.5), unit: 'percent' },
      sales_count: { ...metric('Número de ventas', 2), unit: 'count' },
      average_ticket: metric('Ticket promedio', 69),
    },
    series: [
      {
        date: '2026-08-20',
        sales: 138,
        net_revenue: 120,
        collected: 100,
        expenses: 30,
        cogs: 68,
        gross_profit: 52,
      },
    ],
    rankings: {
      products: [
        {
          id: 'product-1',
          name: 'Producto rentable',
          sku: 'PR-1',
          category: 'General',
          units: 2,
          revenue: 120,
          sales: 138,
          cogs: 68,
          gross_profit: 52,
          margin_percent: 43.3,
          previous_revenue: 40,
          change_percent: 200,
        },
      ],
      sales_by_category: [{ id: 'category-1', name: 'General', revenue: 120, change_percent: 10 }],
      sales_by_user: [{ id: 'user-1', name: 'Operador', revenue: 120, change_percent: 10 }],
      customers: [],
      suppliers: [],
      expense_categories: [
        { id: 'expense-1', name: 'Servicios', amount: 30, count: 1, change_percent: 10 },
      ],
    },
    attention: {
      low_stock: [],
      immobilized_stock: [],
      inactive_customers: [],
      overdue_receivables: [],
      overdue_payables: [],
      pending_documents: { total: 0, issued: 0, rejected: 0 },
    },
    filter_options: {
      products: [],
      product_categories: [],
      expense_categories: [],
      customers: [],
      suppliers: [],
      users: [],
      warehouses: [],
      payment_methods: [],
    },
    data_quality: {
      estimated_cogs_lines: 0,
      profitability_is_estimate: true,
      formal_accounting: false,
      note: 'Estimación gerencial.',
    },
  };
}

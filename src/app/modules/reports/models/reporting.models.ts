export type MetricKind = 'financial' | 'operational' | 'management_estimate';
export type MetricUnit = 'currency' | 'percent' | 'count';
export type MetricTrend = 'up' | 'down' | 'flat' | 'new';

export interface ReportMetric {
  label: string;
  value: number;
  previous: number;
  change_percent: number | null;
  trend: MetricTrend;
  kind: MetricKind;
  unit: MetricUnit;
  currency: string | null;
  help: string;
}

export interface ReportingSummary {
  tax?: ReportMetric;
  returns?: ReportMetric;
  new_customers?: ReportMetric;
  sales: ReportMetric;
  collected: ReportMetric;
  receivables: ReportMetric;
  expenses: ReportMetric;
  payables: ReportMetric;
  net_revenue: ReportMetric;
  cogs: ReportMetric;
  gross_profit: ReportMetric;
  operating_result: ReportMetric;
  gross_margin_percent: ReportMetric;
  sales_count: ReportMetric;
  average_ticket: ReportMetric;
}

export interface ReportSeriesPoint {
  date: string;
  sales: number;
  net_revenue: number;
  collected: number;
  expenses: number;
  cogs: number;
  gross_profit: number;
}

export interface ProductRanking {
  id: string;
  name: string;
  sku: string | null;
  category: string;
  units: number;
  revenue: number;
  sales: number;
  cogs: number;
  gross_profit: number;
  margin_percent: number;
  discounts?: number;
  returns?: number;
  previous_revenue: number;
  change_percent: number | null;
  last_sale_date?: string;
  unit_id?: string | null;
  unit_code?: string;
  unit_name?: string;
  unit_symbol?: string;
  unit_dimension?: string;
  unit_precision?: number;
}

export interface NamedRanking {
  id: string | null;
  name: string;
  revenue?: number;
  amount?: number;
  units?: number;
  sales?: number;
  cogs?: number;
  gross_profit?: number;
  margin_percent?: number;
  sales_count?: number;
  count?: number;
  previous_revenue?: number;
  previous_amount?: number;
  change_percent: number | null;
  unit_name?: string;
  unit_symbol?: string;
  unit_dimension?: string;
}

export interface CustomerAnalytics {
  id: string;
  name: string;
  revenue: number;
  sales_count: number;
  average_ticket: number;
  first_purchase_date: string | null;
  last_purchase_date: string | null;
  days_since_purchase: number | null;
  frequency_days: number | null;
  outstanding: number;
  overdue: number;
  new: boolean;
  frequent: boolean;
  inactive: boolean;
}

export interface SupplierAnalytics {
  id: string;
  name: string;
  purchases: number;
  paid: number;
  purchase_count: number;
  outstanding: number;
  overdue: number;
}

export interface LowStockAlert {
  product_id: string;
  product_name: string;
  sku: string | null;
  warehouse_id: string;
  warehouse_name: string | null;
  stock: number;
  reserved_stock: number;
  available_stock: number;
  min_stock: number;
  unit_id: string | null;
  unit_code: string;
  unit_name: string;
  unit_symbol: string;
  unit_dimension: string;
  unit_precision: number;
}

export interface OverdueAlert {
  id: string;
  partner_id: string;
  partner_name: string;
  due_date: string;
  days_overdue: number;
  balance: number;
  document_number?: string;
  source?: 'purchase' | 'expense';
  source_number?: string;
}

export interface ReportOption {
  id: string;
  name: string;
  sku?: string | null;
}

export interface ReportFilterOptions {
  products: ReportOption[];
  product_categories: ReportOption[];
  expense_categories: ReportOption[];
  customers: ReportOption[];
  suppliers: ReportOption[];
  users: ReportOption[];
  warehouses: ReportOption[];
  payment_methods: string[];
}

export interface ReportFilters {
  comparison?: 'previous' | 'week' | 'month' | 'quarter' | 'year';
  from: string;
  to: string;
  timezone: string;
  product_id: string | null;
  product_category_id: string | null;
  expense_category_id: string | null;
  customer_id: string | null;
  supplier_id: string | null;
  user_id: string | null;
  warehouse_id: string | null;
  payment_method: string | null;
  inactive_days: number;
}

export interface ReportMeta {
  currency: string;
  timezone: string;
  period: { from: string; to: string; days: number };
  previous_period: { from: string; to: string; days: number };
  generated_at: string;
  filters: Partial<ReportFilters>;
  scope_notes: Record<string, string>;
}

export interface AnalyticsReport {
  details?: ReportDetails;
  meta: ReportMeta;
  summary: ReportingSummary;
  series: ReportSeriesPoint[];
  rankings: {
    products: ProductRanking[];
    sales_by_category: NamedRanking[];
    sales_by_user: NamedRanking[];
    customers: CustomerAnalytics[];
    suppliers: SupplierAnalytics[];
    expense_categories: NamedRanking[];
  };
  attention: {
    low_stock: LowStockAlert[];
    immobilized_stock: Array<Record<string, unknown>>;
    inactive_customers: CustomerAnalytics[];
    overdue_receivables: OverdueAlert[];
    overdue_payables: OverdueAlert[];
    pending_documents: { total: number; issued: number; rejected: number };
  };
  filter_options: ReportFilterOptions;
  data_quality: {
    estimated_cogs_lines: number;
    profitability_is_estimate: boolean;
    formal_accounting: boolean;
    note: string;
  };
}

export interface DashboardReport {
  chart_data?: {
    period: { from: string; to: string; days: number };
    series: ReportSeriesPoint[];
    sales_by_category: Array<{ name: string; revenue: number }>;
  };
  operation?: { sales: ReportMetric; count: ReportMetric; refunds: ReportMetric; products: Array<{ id: string; name: string; amount: number }> };
  details?: ReportDetails;
  meta: ReportMeta;
  summary: ReportingSummary;
  series: ReportSeriesPoint[];
  highlights: {
    products: ProductRanking[];
    customers: CustomerAnalytics[];
    expense_categories: NamedRanking[];
    users?: NamedRanking[];
    payment_methods?: Array<{ method: string; amount: number; customers: number }>;
  };
  attention: {
    low_stock: LowStockAlert[];
    inactive_customers: CustomerAnalytics[];
    overdue_receivables: OverdueAlert[];
    overdue_payables: OverdueAlert[];
    pending_documents: { total: number; issued: number; rejected: number };
  };
  data_quality: AnalyticsReport['data_quality'];
}

export type ReportView =
  'sales' | 'products' | 'customers' | 'suppliers' | 'expenses' | 'profitability' | 'payments' | 'taxes' | 'team';

export interface ReportDetails {
  taxes: Array<{ rate: string; base: number; amount: number }>;
  product_history: Array<{ date: string; units: number; revenue: number; cost: number; price: number; unit_cost: number }>;
  expense_history: Array<{ id: string; date: string; supplier: string; category: string; description: string; amount: number }>;
  expenses_by_supplier: Array<{ id: string | null; name: string; amount: number; count: number }>;
  customer_payments: Array<{ customer_id: string; customer: string; method: string; amount: number }>;
}

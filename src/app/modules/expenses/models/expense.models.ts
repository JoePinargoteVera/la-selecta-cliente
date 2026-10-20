export type ExpenseStatus = 'pending' | 'partial' | 'paid' | 'overdue' | 'cancelled';

export interface ExpenseCategory { id: string; name: string; description?: string | null; active: boolean }
export interface CostCenter { id: string; code: string; name: string; description?: string | null; active: boolean }
export interface ExpensePayment { id: string; amount: number; paid_at: string; method: string; reference?: string | null; notes?: string | null; reversed_at?: string | null; reversal_reason?: string | null }
export interface ExpenseAttachment { id: string; original_name: string; mime_type: string; size: number; download_url: string }
export interface ExpenseRecurrence {
  id: string; description: string; frequency: 'weekly' | 'monthly' | 'yearly'; interval: number;
  next_run_date: string; ends_at?: string | null; total: number; active: boolean; generated_count: number;
  category?: Pick<ExpenseCategory, 'id' | 'name'>;
}
export interface Expense {
  id: string; company_id: string; expense_category_id: string; partner_id?: string | null;
  cost_center_id?: string | null; recurrence_id?: string | null; reference_number?: string | null;
  description: string; expense_date: string; due_date?: string | null; currency: string;
  subtotal: number; tax_total: number; total: number; paid_amount: number; balance: number;
  status: ExpenseStatus; notes?: string | null; cancellation_reason?: string | null;
  category?: Pick<ExpenseCategory, 'id' | 'name'>;
  partner?: { id: string; name: string; identification?: string | null } | null;
  cost_center?: Pick<CostCenter, 'id' | 'code' | 'name'> | null;
  payments: ExpensePayment[]; attachments: ExpenseAttachment[];
  recurrence?: Pick<ExpenseRecurrence, 'id' | 'frequency' | 'interval' | 'next_run_date' | 'active'> | null;
}
export interface ExpensePayload {
  expense_category_id: string; partner_id?: string | null; cost_center_id?: string | null;
  reference_number?: string | null; description: string; expense_date: string; due_date?: string | null;
  currency: string; subtotal: string; tax_total: string; notes?: string | null;
  recurrence?: { enabled: boolean; frequency?: 'weekly' | 'monthly' | 'yearly'; interval?: number; due_days?: number; next_run_date?: string; ends_at?: string | null };
}
export interface ExpenseListResponse { data: Expense[]; meta: { current_page: number; last_page: number; per_page: number; total: number } }
export interface ExpenseSummaryTotals { accrued: number; paid: number; balance: number; overdue: number }
export interface ExpenseSummaryRow { id?: string | null; label: string; accrued: number; paid: number; balance: number }
export interface ExpenseSummaryResponse { data: ExpenseSummaryRow[]; totals: ExpenseSummaryTotals }
export interface ApiData<T> { data: T; message?: string }
export interface ExpenseFilters {
  search?: string; status?: ExpenseStatus | ''; category_id?: string; partner_id?: string;
    date_from?: string; date_to?: string; per_page?: number; page?: number;
}

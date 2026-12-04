import { Invoice } from '../../invoices/models/invoice.models';

export type CashSessionStatus = 'open' | 'closing' | 'closed';
export type CashMovementType = 'cash_in' | 'cash_out' | 'withdrawal' | 'deposit' | 'adjustment';

export interface CashRegister {
  id: string;
  code: string;
  name: string;
  warehouse_id: string | null;
  active: boolean;
  occupied?: boolean;
  warehouse?: { id: string; name: string } | null;
  establishment?: string | null;
  emission_point?: string | null;
  settings?: {
    difference_tolerance?: string | number;
    denominations?: number[];
    receipt_width_mm?: 58 | 80;
  };
}

export interface CashMovement {
  id: string;
  type: string;
  direction: 'in' | 'out';
  amount: string;
  reason: string;
  reference?: string | null;
  occurred_at: string;
}

export interface CashSession {
  id: string;
  cash_register_id: string;
  user_id: string;
  status: CashSessionStatus;
  opening_amount: string;
  opened_at: string;
  opening_notes?: string | null;
  opener?: { id: string; name: string } | null;
  closing_started_at?: string | null;
  closing_requester?: { id: string; name: string } | null;
  closed_at?: string | null;
  closer?: { id: string; name: string } | null;
  closing_notes?: string | null;
  expected_cash?: string | null;
  counted_cash?: string | null;
  difference?: string | null;
  register: CashRegister;
  cashier?: { id: string; name: string } | null;
  movements?: CashMovement[];
  count_breakdown?: Array<{ denomination: number; quantity: number }>;
  difference_reason?: string | null;
  approved_at?: string | null;
  approver?: { id: string; name: string } | null;
}

export interface PosPaymentMethod {
  id: string;
  name: string;
  type: 'cash' | 'card' | 'transfer' | 'check' | 'other' | string;
  sri_code?: string | null;
  affects_cash: boolean;
  requires_reference: boolean;
}

export interface PosPaymentTerm {
  id: string;
  name: string;
  days: number;
}

export interface PosTax {
  id: string;
  name: string;
  percentage: number | string;
  sri_code?: string | null;
}

export interface PosSetup {
  session: CashSession | null;
  allow_credit_sales: boolean;
  payment_methods: PosPaymentMethod[];
  payment_terms: PosPaymentTerm[];
  taxes: PosTax[];
  permissions: string[];
}

export interface CustomerCredit {
  payment_id: string;
  available_amount: number;
  payment_date: string;
  method: string;
}

export interface CustomerCreditBalance {
  total: number;
  credits: CustomerCredit[];
}

export interface PosCartLine {
  product_id: string;
  category_id?: string | null;
  type: 'product' | 'service';
  name: string;
  code: string;
  quantity: number;
  unit_price: number;
  discount: number;
  promotion_discount?: number;
  promotion_name?: string | null;
  tax_id: string | null;
  tax_rate: number;
  tax_included: boolean;
  tax_configurable: boolean;
  available_stock: number | null;
  track_inventory: boolean;
  allow_fractional_quantity: boolean;
  unit_symbol?: string | null;
}

export interface PosPromotion {
  id: string;
  name: string;
  kind: string;
  value: string;
  starts_at: string;
  ends_at: string;
  product_id: string | null;
  category_id: string | null;
  scope: string;
  buy_quantity: number | null;
  get_quantity: number | null;
  active_now: boolean;
}

export interface PosPaymentLine {
  payment_method_id: string;
  amount: number;
  received_amount: number;
  reference: string;
}

export interface PosSalePayload {
  cash_session_id: string;
  suspended_document_id?: string;
  suspended_sale_id?: string;
  partner_id: string | null;
  is_final_consumer: boolean;
  payment_term_id?: string | null;
  credit_amount: string;
  keep_excess_as_advance: boolean;
  advance_allocations: Array<{ payment_id: string; amount: string }>;
  payments: Array<{
    payment_method_id: string;
    amount: string;
    received_amount?: string;
    reference?: string;
  }>;
  items: Array<{
    product_id: string;
    tax_id: string | null;
    description: string;
    quantity: string;
    unit_price: string;
    discount: string;
    tax_included: boolean;
  }>;
}

export interface PosSaleResult {
  document: Invoice & {
    pos_status?: string;
    pos_reference?: string | null;
    cash_session_id?: string | null;
  };
  payments: Array<{
    id: string;
    amount: string;
    received_amount?: string | null;
    change_amount?: string | null;
    payment_method?: PosPaymentMethod | null;
    is_advance?: boolean;
  }>;
  applied_credits: Array<{ payment_id: string; amount: number }>;
}

export interface CashSessionReport {
  session: CashSession;
  sales_total: string;
  collected_total: string;
  credit_total: string;
  payments_by_method: Record<string, string>;
  sales_count: number;
  average_ticket: string;
  expected_cash: string;
  movement_totals: Record<string, string>;
}

export interface PosRefund {
  id: string;
  document_id: string;
  cash_session_id: string;
  total: string;
  status: 'completed' | 'reversed';
  fiscal_status: 'credit_note_required' | 'credit_note_issued' | 'not_required' | 'not_permitted';
  reason: string;
  restock: boolean;
  processed_at: string;
  payment_method: PosPaymentMethod;
  items: Array<{
    id: string;
    document_item_id: string;
    description: string;
    quantity: string;
    total: string;
  }>;
}

export interface CashDashboard {
  filters: Record<string, unknown>;
  cashiers: Array<{ id: string; name: string }>;
  totals: {
    sessions: number;
    open_sessions: number;
    pending_approval: number;
    sales: string;
    collected: string;
    credit: string;
    differences: string;
  };
  rows: Array<{
    session: CashSession;
    sales_total: string;
    collected_total: string;
    credit_total: string;
    sales_count: number;
    average_ticket: string;
    expected_cash: string;
    payments_by_method: Record<string, string>;
  }>;
}

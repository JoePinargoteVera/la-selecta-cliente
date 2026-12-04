export type ReceivableStatus = 'open' | 'partial' | 'paid' | 'overdue' | 'cancelled';
export type PaymentMethod = 'cash' | 'transfer' | 'card' | 'check' | 'other';

export interface Receivable {
  id: string;
  document_id: string;
  partner_id: string;
  installment_number: number;
  due_date: string;
  amount: number;
  paid_amount: number;
  credited_amount?: number;
  balance: number;
  status: ReceivableStatus;
  document?: { id: string; number: string; issue_date: string; currency: string; status: string };
  partner?: { id: string; name: string; identification?: string | null };
}

export interface PaymentAllocation {
  id: string;
  receivable_id: string;
  amount: number;
  entry_type: 'application' | 'reversal';
  document_number?: string | null;
}

export interface Payment {
  id: string;
  batch_id: string;
  partner_id: string;
  entry_type: 'receipt' | 'reversal';
  status: 'posted' | 'reversed';
  method: PaymentMethod;
  amount: number;
  received_amount?: number | null;
  change_amount?: number;
  payment_method?: { id: string; name: string; type: string; affects_cash: boolean } | null;
  document?: { id: string; number: string } | null;
  allocated_amount: number;
  unapplied_amount: number;
  currency: string;
  reference?: string | null;
  notes?: string | null;
  payment_date: string;
  reverses_payment_id?: string | null;
  partner?: { id: string; name: string; identification?: string | null };
  allocations: PaymentAllocation[];
}

export interface AgingTotals {
  current: number;
  days_1_30: number;
  days_31_60: number;
  days_61_90: number;
  days_91_plus: number;
  outstanding: number;
  unapplied_credits: number;
}

export interface UnappliedCredit {
  payment_id: string;
  partner_id: string;
  partner_name: string;
  currency: string;
  available_amount: number;
  payment_date: string;
}

export interface AgingReport {
  as_of: string;
  currency: string;
  totals: AgingTotals;
  receivables: Receivable[];
  credits: UnappliedCredit[];
  credit_notes?: Array<{ id: string; number: string; partner_name: string; currency: string; available_amount: number }>;
  customers: Array<{ id: string; name: string; identification?: string | null }>;
}

export interface CollectionPayload {
  partner_id: string;
  currency: 'USD';
  payment_date: string;
  notes?: string;
  allow_unapplied: boolean;
  payments: Array<{ method: PaymentMethod; amount: number; reference?: string }>;
  allocations: Array<{ receivable_id: string; amount: number }>;
}

export interface ApiData<T> {
  data: T;
}
export interface CollectionResponse extends ApiData<Payment[]> {
  batch_id: string;
  message: string;
}

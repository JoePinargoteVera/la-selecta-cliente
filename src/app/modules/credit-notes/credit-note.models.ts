import { Invoice } from '../invoices/models/invoice.models';

export type CreditNoteKind = 'return' | 'discount' | 'cancellation';

export interface CreditNote extends Invoice {
  original_document_id: string;
  original_document: { id: string; number: string; issue_date: string; access_key: string | null };
  pos_refund_id: string | null;
  kind: CreditNoteKind;
  reason: string;
  restock: boolean;
  credit_applied_at: string | null;
  applied_amount: string;
  refunded_amount: string;
  available_credit: string;
  can_discard: boolean;
  settlements: Array<{
    id: string;
    kind: 'receivable' | 'refund';
    amount: string;
    receivable_id: string | null;
    document_number?: string | null;
    installment_number?: number | null;
    pos_refund_id: string | null;
    reference: string | null;
    payment_method: string | null;
    processed_at: string;
  }>;
}

export interface CreditNoteSource {
  invoice: Invoice;
  items: Array<{
    document_item_id: string;
    description: string;
    quantity: string;
    unit_price: string;
    tax_rate: string;
    available_quantity: string;
    available_subtotal: string;
    available_tax: string;
  }>;
  pending_refunds: Array<{ id: string; total: string; reason: string }>;
}

export interface CreditNotePayload {
  original_document_id: string;
  kind: CreditNoteKind;
  reason: string;
  restock: boolean;
  issue_now?: boolean;
  pos_refund_id?: string | null;
  items: Array<{ document_item_id: string; quantity?: string; base_amount?: string }>;
}

export interface CreditNotePreview {
  subtotal: string;
  discount_total: string;
  tax_total: string;
  total: string;
  items: Array<{
    description: string;
    quantity: string;
    tax_rate: string;
    subtotal: string;
    tax_amount: string;
    total: string;
  }>;
}

export interface CreditNoteOptions {
  invoices: Array<{ id: string; number: string; partner_name: string; issue_date: string }>;
  payment_methods: Array<{
    id: string;
    name: string;
    requires_reference: boolean;
    affects_cash: boolean;
  }>;
  cash_sessions: Array<{ id: string; name: string }>;
}

export interface CreditReceivable {
  id: string;
  number: string;
  installment_number: number;
  balance: string;
}

export type InvoiceStatus =
  'draft' | 'issued' | 'authorized' | 'processing' | 'rejected' | 'cancelled' | string;

export type DecimalInput = string | number;

export interface InvoiceSriProcess {
  state:
    | 'queued'
    | 'processing'
    | 'received'
    | 'pending'
    | 'authorized'
    | 'rejected'
    | 'failed'
    | string;
  stage: string;
  attempts: number;
  reception_accepted_at?: string | null;
  next_attempt_at?: string | null;
  last_error?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
}

export interface InvoiceSriStatus {
  document_id: string;
  status: InvoiceStatus;
  sri_status?: string | null;
  sri_process?: InvoiceSriProcess | null;
  sri_response?: unknown;
}

export interface InvoiceItem {
  id?: string;
  product_id?: string | null;
  product_tax_id?: string | null;
  product_type?: string;
  code?: string | null;
  sku?: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  discount?: number;
  source_unit_price?: number;
  source_discount?: number;
  tax_included?: boolean;
  subtotal?: number;
  tax_rate?: number;
  tax_amount?: number | null;
  total?: number | null;
  refunded_quantity?: string;
  refundable_quantity?: string;
  tax_id?: string | null;
  tax?: {
    id: string;
    name: string;
    percentage: number;
    sri_code?: string | null;
  } | null;
}

export interface Invoice {
  id: string;
  company_id: string;
  partner_id: string | null;
  is_final_consumer?: boolean;
  type: string;
  number: string;
  legal_number?: string | null;
  sri_number?: string | null;
  document_number?: string | null;
  sequence_number?: string | null;
  sequential_number?: string | null;
  sequential?: string | number | null;
  secuencial?: string | number | null;
  sri_sequential?: string | number | null;
  establishment?: string | null;
  emission_point?: string | null;
  estab?: string | null;
  pto_emi?: string | null;
  ptoEmi?: string | null;
  access_key?: string | null;
  clave_acceso?: string | null;
  authorization_number?: string | null;
  authorization_date?: string | null;
  environment?: string | null;
  xml?: string | null;
  authorized_xml?: string | null;
  authorization_xml?: string | null;
  signed_xml?: string | null;
  sri_xml?: string | null;
  ride_xml?: string | null;
  xml_autorizado?: string | null;
  xml_firmado?: string | null;
  status: InvoiceStatus;
  sri_status?: string | null;
  sri_process?: InvoiceSriProcess | null;
  sri_response?: unknown;
  subtotal: number;
  discount_total?: number;
  tax_total: number;
  total: number;
  currency: string;
  issue_date?: string | null;
  issued_at?: string | null;
  created_at?: string | null;
  transaction_at?: string | null;
  issued_by?: string | null;
  seller?: { id: string; name: string; email?: string | null } | null;
  is_pos?: boolean;
  payment_terms_days?: number;
  payment_method_id?: string | null;
  payment_method?: { id: string; name: string; sri_code: string } | null;
  sale_condition?: 'cash' | 'credit';
  payment_term_id?: string | null;
  payment_term?: { id: string; name: string; days: number; active: boolean } | null;
  due_date?: string | null;
  paid_amount?: number;
  credited_amount?: number;
  balance?: number;
  payment_status?: 'unpaid' | 'partial' | 'paid' | 'overdue' | 'cancelled';
  receivables?: Array<{
    id: string;
    installment_number: number;
    due_date: string;
    amount: number;
    paid_amount: number;
    credited_amount?: number;
    balance: number;
    status: string;
  }>;
  payments?: Array<{
    id: string;
    batch_id: string;
    method: string;
    payment_method?: {
      id: string;
      name: string;
      type: string;
      affects_cash: boolean;
    } | null;
    amount: number;
    received_amount?: number | null;
    change_amount: number;
    reference?: string | null;
    payment_date: string;
  }>;
  partner?: {
    id: string;
    name: string;
    identification?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  } | null;
  company?: {
    id: string;
    name: string;
    trade_name?: string | null;
    ruc?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  } | null;
  items: InvoiceItem[];
}

export interface InvoiceEmailResponse {
  message: string;
}

export interface CreateInvoicePayload {
  company_id?: string;
  partner_id: string | null;
  is_final_consumer?: boolean;
  issue_date?: string;
  currency?: string;
  issue_now?: boolean;
  sale_condition: 'cash' | 'credit';
  payment_method_id?: string;
  payment_term_id?: string | null;
  installments?: Array<{ due_date: string; amount: DecimalInput }>;
  items: Array<{
    product_id?: string | null;
    tax_id?: string | null;
    description: string;
    quantity: DecimalInput;
    unit_price: DecimalInput;
    discount?: DecimalInput;
    tax_included?: boolean;
  }>;
}

export interface InvoicePreviewPayload {
  currency: 'USD';
  items: CreateInvoicePayload['items'];
}

export interface InvoicePreviewLine {
  index: number;
  product_id: string | null;
  tax_id: string | null;
  description: string;
  tax_included: boolean;
  quantity: string;
  source_unit_price: string;
  source_discount: string;
  unit_price: string;
  discount: string;
  gross_subtotal: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  tax_name: string | null;
  tax_sri_code: string | null;
}

export interface InvoicePreviewTax {
  tax_id: string | null;
  name: string | null;
  sri_code: string | null;
  rate: string;
  base: string;
  amount: string;
}

export interface InvoicePreview {
  currency: 'USD';
  rounding: 'HALF_UP_PER_LINE';
  gross_subtotal: string;
  discount_total: string;
  subtotal: string;
  tax_total: string;
  total: string;
  taxes: InvoicePreviewTax[];
  lines: InvoicePreviewLine[];
}

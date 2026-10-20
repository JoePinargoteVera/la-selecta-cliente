export type PurchaseStatus = 'draft' | 'received' | 'partially_returned' | 'returned' | 'cancelled';
export type PayableStatus = 'open' | 'partial' | 'paid' | 'overdue' | 'cancelled';
export type PaymentMethod = 'cash' | 'transfer' | 'card' | 'check' | 'other';

export interface Supplier {
  id: string;
  name: string;
  identification?: string | null;
  roles: string[];
}
export interface ProcurementProduct {
  id: string;
  name: string;
  type: 'product' | 'service' | 'raw_material';
  cost?: number | string | null;
  tax_id?: string | null;
  base_unit_id?: string | null;
  base_unit?: {
    id: string;
    code: string;
    name: string;
    symbol: string;
    decimal_precision: number;
  } | null;
  track_inventory?: boolean;
  allow_fractional_quantity?: boolean;
  supplier_ids?: string[];
  track_batches?: boolean;
  track_expiration?: boolean;
}
export interface ProcurementTax {
  id: string;
  name: string;
  percentage: number;
}
export interface Warehouse {
  id: string;
  name: string;
  active: boolean;
}
export interface PurchaseItem {
  id: string;
  line_number: number;
  product_id?: string | null;
  tax_id?: string | null;
  warehouse_id?: string | null;
  batch_code?: string | null;
  expires_on?: string | null;
  description: string;
  quantity: number;
  returned_quantity: number;
  unit_cost: number;
  discount: number;
  tax_rate: number;
  subtotal: number;
  tax_total: number;
  total: number;
  product?: Pick<
    ProcurementProduct,
    | 'id'
    | 'name'
    | 'type'
    | 'base_unit_id'
    | 'base_unit'
    | 'track_inventory'
    | 'track_batches'
    | 'track_expiration'
    | 'allow_fractional_quantity'
  > | null;
}
export interface Payable {
  id: string;
  purchase_id?: string | null;
  expense_id?: string | null;
  partner_id: string;
  source: 'purchase' | 'expense';
  source_number: string;
  installment_number: number;
  due_date: string;
  currency: string;
  amount: number;
  paid_amount: number;
  credit_amount: number;
  balance: number;
  status: PayableStatus;
  partner?: Pick<Supplier, 'id' | 'name' | 'identification'>;
}
export interface PurchaseAttachment {
  id: string;
  original_name: string;
  mime_type: string;
  size: number;
  download_url: string;
}
export interface PurchaseReturn {
  id: string;
  number: string;
  return_date: string;
  total: number;
  reason: string;
}
export interface Purchase {
  id: string;
  supplier_id: string;
  warehouse_id?: string | null;
  number: string;
  issue_date: string;
  due_date: string;
  currency: string;
  status: PurchaseStatus;
  subtotal: number;
  discount_total: number;
  tax_total: number;
  total: number;
  notes?: string | null;
  received_at?: string | null;
  cancellation_reason?: string | null;
  supplier?: Supplier;
  warehouse?: Warehouse | null;
  items: PurchaseItem[];
  attachments: PurchaseAttachment[];
  returns: PurchaseReturn[];
  payable?: Payable | null;
}
export interface PurchasePayload {
  supplier_id: string | null;
  warehouse_id?: string | null;
  number: string;
  issue_date: string;
  due_date?: string | null;
  currency: string;
  notes?: string | null;
  items: Array<{
    product_id?: string | null;
    batch_code?: string | null;
    expires_on?: string | null;
    tax_id?: string | null;
    warehouse_id?: string | null;
    description: string;
    quantity: number;
    unit_cost: number;
    discount: number;
  }>;
}
export interface OutgoingPayment {
  id: string;
  batch_id: string;
  partner_id: string;
  direction: 'outbound';
  entry_type: 'disbursement' | 'reversal';
  status: 'posted' | 'reversed';
  method: PaymentMethod;
  amount: number;
  allocated_amount: number;
  unapplied_amount: number;
  currency: string;
  reference?: string | null;
  notes?: string | null;
  payment_date: string;
  reverses_payment_id?: string | null;
  partner?: Pick<Supplier, 'id' | 'name' | 'identification'>;
}
export interface PayableAging {
  as_of: string;
  totals: { outstanding: number; overdue: number; open_count: number };
  buckets: {
    current: number;
    days_1_30: number;
    days_31_60: number;
    days_61_90: number;
    days_91_plus: number;
  };
  payables: Payable[];
}
export interface ApiData<T> {
  data: T;
  message?: string;
  batch_id?: string;
}

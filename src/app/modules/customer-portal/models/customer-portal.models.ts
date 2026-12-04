export interface PortalDocument {
  id: string;
  type: 'invoice' | 'credit_note';
  number: string;
  access_key: string;
  issue_date: string;
  authorization_date: string | null;
  subtotal: string;
  discount_total: string;
  tax_total: string;
  total: string;
  paid_amount: string;
  balance: string;
  payment_status: string;
  currency: string;
  issuer: { name: string; ruc: string; email?: string; phone?: string; address?: string };
  ride?: PortalRide;
  items?: PortalDocumentItem[];
  receivables?: PortalReceivable[];
}
export interface PortalRide {
  issuer: {
    business_name: string;
    trade_name: string;
    ruc: string;
    head_office_address: string;
    establishment_address: string;
    email: string;
    phone: string;
    accounting_required: string;
  };
  document: {
    number: string;
    authorization_number: string;
    authorization_date: string;
    environment: string;
    emission: string;
    access_key: string;
    barcode: string | null;
    modified_number?: string | null;
    modified_issue_date?: string | null;
    reason?: string | null;
  };
  buyer: {
    business_name: string;
    identification: string;
    address: string;
    email: string;
    phone: string;
    issue_date: string;
    currency: string;
  };
  details: Array<{
    main_code: string;
    auxiliary_code: string;
    description: string;
    additional_details: Array<{ name: string; value: string }>;
    quantity: string;
    unit_price: string;
    discount: string;
    subtotal: string;
    tax_rate: string;
  }>;
  additional_information: Array<{ name: string; value: string }>;
  payments: Array<{ method: string; total: string; term: string; time_unit: string }>;
  totals: {
    total_without_taxes: string;
    discount: string;
    taxes: Array<{ base_label: string; base: string; value_label: string; value: string; percentage_code: string }>;
    tax_total: string;
    tip: string;
    total: string;
    currency: string;
  };
  generated_from_authorized_xml: boolean;
}
export interface PortalDocumentItem {
  id: string;
  description: string;
  sku: string | null;
  quantity: string;
  unit_price: string;
  discount: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
}
export interface PortalReceivable {
  due_date: string;
  amount: string;
  paid_amount: string;
  balance: string;
  status: string;
}
export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}
export interface PortalDocumentsResponse {
  data: PortalDocument[];
  meta: PaginationMeta;
}
export interface PortalAccessResponse {
  customer: PortalCustomer;
}
export interface PortalCustomer {
  id: string;
  identification: string;
  email: string;
  email_verified_at: string;
}
export interface PortalMeResponse {
  data: PortalCustomer;
}
export interface PortalDashboard {
  authorized_documents: number;
  billed_total: string;
  outstanding_balance: string;
  overdue_balance: string;
  currency: string;
  recent_documents: PortalDocument[];
}
export interface PortalPayment {
  id: string;
  date: string;
  amount: string;
  currency: string;
  entry_type: string;
  method: string;
  reference: string | null;
  document: { id: string; number: string } | null;
}
export interface PortalProfile {
  name: string;
  identification_type: string;
  identification: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  access_email: string;
  company: { name: string };
}
export interface PortalProduct {
  id: string;
  name: string;
  description: string | null;
  sku: string | null;
  type: string;
  category: { id: string; name: string } | null;
  unit: { name: string; symbol: string } | null;
  price: string;
  promotional_price?: string | null;
  currency: string;
  tax_included: boolean;
  tax: { name: string; rate: string } | null;
  availability: 'available' | 'low_stock' | 'out_of_stock';
  available_quantity: string | null;
  images: PortalProductImage[];
  promotions?: Array<{ id: string; name: string; kind: string; value: string; buy_quantity: number | null; get_quantity: number | null; required_purchases: number | null; starts_at: string; ends_at: string; weekdays: number[] | null; time_from: string | null; time_to: string | null; festivity: string | null }>;
}
export interface PortalProductImage {
  id: string;
  url: string;
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number;
}
export interface QuoteItem {
  productId: string;
  quantity: string;
}
export interface QuotePreview {
  calculated_at: string;
  currency: string;
  lines: Array<{
    product_id: string;
    description: string;
    quantity: string;
    source_unit_price: string;
    source_discount: string;
    unit_price: string;
    tax_rate: string;
    tax_included: boolean;
    gross_subtotal: string;
    discount: string;
    subtotal: string;
    tax_amount: string;
    total: string;
    promotion_rules: Array<{
      name: string;
      kind: string;
      value: string;
      buy_quantity: number | null;
      get_quantity: number | null;
    }>;
  }>;
  unavailable_items: Array<{ product_id: string; name: string | null; reason: string }>;
  totals: { gross_subtotal: string; discount_total: string; subtotal: string; tax_total: string; total: string } | null;
  disclaimer: string;
}

export interface Company {
  id: string;
  name: string;
  trade_name?: string | null;
  ruc: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  environment?: 'test' | 'prod';
  allow_credit_sales?: boolean;
}

export type BusinessNotificationEvent =
  'price_suggestion' | 'price_changed' | 'low_stock' | 'lot_expiring';
export type BusinessNotificationChannel = 'system' | 'email' | 'push';
export interface BusinessPolicy {
  allow_credit_sales: boolean;
  price_mode: 'manual' | 'automatic';
  price_markup_percent: number | string | null;
  consider_purchase_discount: boolean;
  lot_expiry_notice_days: number;
  notifications: Record<BusinessNotificationEvent, BusinessNotificationChannel[]>;
}

export interface UpdateCompanyRequest {
  name: string;
  trade_name?: string | null;
  ruc: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  environment: 'test' | 'prod';
}

export interface PaymentMethod {
  id: string;
  company_id: string;
  name: string;
  sri_code: SriPaymentCode;
  active: boolean;
}

export type SriPaymentCode = '01' | '15' | '16' | '17' | '18' | '19' | '20' | '21';

export interface CreatePaymentMethodRequest {
  name: string;
  sri_code: SriPaymentCode;
  active: boolean;
}

export type UpdatePaymentMethodRequest = Partial<CreatePaymentMethodRequest>;

export interface PaymentTerm {
  id: string;
  company_id: string;
  name: string;
  days: number;
  active: boolean;
}

export interface CreatePaymentTermRequest {
  name: string;
  days: number;
  active: boolean;
}

export type UpdatePaymentTermRequest = Partial<CreatePaymentTermRequest>;

export interface Warehouse {
  id: string;
  company_id: string;
  name: string;
  location?: string | null;
  active: boolean;
}

export interface CreateWarehouseRequest {
  name: string;
  location?: string | null;
  active: boolean;
}

export type UpdateWarehouseRequest = Partial<CreateWarehouseRequest>;

export interface Tax {
  id: string;
  company_id: string;
  name: string;
  percentage: number;
  sri_code?: string | null;
  active: boolean;
}

export interface CreateTaxRequest {
  company_id: string;
  name: string;
  percentage: number;
  sri_code?: string | null;
  active: boolean;
}

export type UpdateTaxRequest = Partial<Omit<CreateTaxRequest, 'company_id'>>;

export type SriDocumentType = 'invoice' | 'credit_note' | 'debit_note' | 'retention' | 'remission';

export interface Sequence {
  id: string;
  company_id: string;
  document_type: SriDocumentType;
  establishment: string;
  emission_point: string;
  current_number: number;
  active?: boolean;
}

export interface SaveSequenceRequest {
  document_type: SriDocumentType;
  establishment: string;
  emission_point: string;
  current_number: number;
  admin_password: string;
}

export interface DigitalCertificate {
  id: string;
  company_id: string;
  alias?: string | null;
  keystore_type: string;
  full_chain: boolean;
  is_active: boolean;
  expires_at?: string | null;
}

export interface SaveCertificateRequest {
  company_id: string;
  certificate_base64: string;
  password: string;
  key_password?: string | null;
  alias?: string | null;
  keystore_type: 'pkcs12';
  full_chain: boolean;
  is_active: boolean;
}

export interface Permission {
  id: string;
  name: string;
  description?: string | null;
  active: boolean;
}

export interface Role {
  id: string;
  name: string;
  description?: string | null;
  active: boolean;
  is_system?: boolean;
  permissions?: Permission[];
}

export interface CreateRoleRequest {
  name: string;
  description?: string | null;
  active: boolean;
}

export interface UserManagement {
  id: string;
  company_id: string;
  name: string;
  email: string;
  active: boolean;
  created_at: string;
  roles?: Role[];
}

export interface CreateInvitationRequest {
  email: string;
  role_id: string;
}

export interface CreateInvitationResponse {
  invitation_token: string;
  message: string;
  data: {
    id: string;
    email: string;
    expires_at: string;
    sent_at: string;
    created_at: string;
    invitation_url: string | null;
    role: Role;
  };
}

export interface CompanyInvitation {
  id: string;
  email: string;
  expires_at: string;
  sent_at: string;
  created_at: string;
  invitation_url: string | null;
  role: Role;
}

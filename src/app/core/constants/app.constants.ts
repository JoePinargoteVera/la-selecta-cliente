import { environment } from '../../../environments/environment';

export const APP_API = {
  BASE_URL: environment.apiBaseUrl,
} as const;

export const AUTH_ENDPOINTS = {
  LOGIN: '/auth/login',
  REGISTER: '/auth/register',
  DESKTOP_SETUP_STATUS: '/auth/desktop/setup-status',
  LOGOUT: '/auth/logout',
  REFRESH: '/auth/refresh',
  ME: '/auth/me',
  INVITATIONS: '/auth/invitations',
  ACCEPT_INVITATION: '/auth/invitations/accept',
  FORGOT_PASSWORD: '/auth/forgot-password',
  RESET_PASSWORD: '/auth/reset-password',
  PROFILE: '/auth/profile',
  PASSWORD: '/auth/password',
} as const;

export const PORTAL_ENDPOINTS = {
  REGISTER: '/portal/register',
  LOGIN: '/portal/login',
  REFRESH: '/portal/refresh',
  ME: '/portal/me',
  VERIFY_EMAIL: '/portal/email/verify',
  RESEND_VERIFICATION: '/portal/email/resend',
  LOGOUT: '/portal/logout',
  DOCUMENTS: '/portal/documents',
  DASHBOARD: '/portal/dashboard',
  PAYMENTS: '/portal/payments',
  PROFILE: '/portal/profile',
  CATEGORIES: '/portal/catalog/categories',
  PRODUCTS: '/portal/catalog/products',
  QUOTE_PREVIEW: '/portal/quote/preview',
  FINAL_CONSUMER_VERIFY: '/portal/consumer-final/verify',
  FINAL_CONSUMER_RIDE: '/portal/consumer-final/ride',
  FINAL_CONSUMER_XML: '/portal/consumer-final/xml',
} as const;

export const PARTNER_ENDPOINTS = {
  PARTNERS: '/partners',
} as const;

export const CATEGORY_ENDPOINTS = {
  CATEGORIES: '/categories',
} as const;

export const PRODUCT_ENDPOINTS = {
  PRODUCTS: '/products',
} as const;

export const INVENTORY_ENDPOINTS = {
  INVENTORY: '/inventory',
} as const;

export const TAX_ENDPOINTS = {
  TAXES: '/taxes',
} as const;

export const INVOICE_ENDPOINTS = {
  INVOICES: '/invoices',
} as const;

export const POS_ENDPOINTS = {
  SETUP: '/pos/setup',
  CUSTOMER_CREDITS: '/pos/customers',
  SALES: '/pos/sales',
  SUSPENDED_SALES: '/pos/suspended-sales',
  CASH_REGISTERS: '/cash-registers',
  CASH_SESSIONS: '/cash-sessions',
} as const;

export const EXPENSE_ENDPOINTS = {
  EXPENSES: '/expenses',
  CATEGORIES: '/expense-categories',
  COST_CENTERS: '/cost-centers',
  RECURRENCES: '/expense-recurrences',
} as const;

export const RECEIVABLE_ENDPOINTS = {
  RECEIVABLES: '/receivables',
  AGING: '/receivables/aging',
  PAYMENTS: '/payments',
} as const;

export const PROCUREMENT_ENDPOINTS = {
  PURCHASES: '/purchases',
  PAYABLES: '/payables',
  AGING: '/payables/aging',
  OUTGOING_PAYMENTS: '/outgoing-payments',
  WAREHOUSES: '/warehouses',
} as const;

export const REPORTING_ENDPOINTS = {
  ANALYTICS: '/reports/analytics',
  ANALYTICS_EXPORT: '/reports/analytics/export',
  DASHBOARD: '/dashboard',
} as const;

export const ROLE_ENDPOINTS = {
  ROLES: '/roles',
} as const;

export const PERMISSION_ENDPOINTS = {
  PERMISSIONS: '/permissions',
} as const;

export const USER_ENDPOINTS = {
  USERS: '/users',
} as const;

export const INVITATION_ENDPOINTS = {
  MANAGEMENT: '/invitations',
} as const;

export const AUDIT_ENDPOINTS = {
  LOGS: '/logs',
} as const;

export const SETUP_ENDPOINTS = {
  COMPANIES: '/setup/companies',
  TAXES: '/setup/taxes',
  PRODUCTS: '/setup/products',
  PARTNERS: '/setup/partners',
  SEQUENCES: '/setup/sequences',
  CERTIFICATES: '/setup/certificates',
  PAYMENT_METHODS: '/setup/payment-methods',
  PAYMENT_TERMS: '/setup/payment-terms',
  WAREHOUSES: '/warehouses',
} as const;

export const STORAGE_KEYS = {
  USER: 'user',
  CUSTOMER_PORTAL_CUSTOMER: 'customer_portal_customer',
} as const;

export const LEGACY_TOKEN_STORAGE_KEYS = {
  AUTH_TOKEN: 'auth_token',
  REFRESH_TOKEN: 'refresh_token',
  CUSTOMER_PORTAL_TOKEN: 'customer_portal_token',
  CUSTOMER_PORTAL_REFRESH_TOKEN: 'customer_portal_refresh_token',
  CUSTOMER_PORTAL_EXPIRES_AT: 'customer_portal_expires_at',
} as const;

export const PARTNER_TYPES = [
  { value: 'customer', label: 'Cliente' },
  { value: 'supplier', label: 'Proveedor' },
] as const;

export const IDENTIFICATION_TYPES = [
  { value: 'ci', label: 'Cedula' },
  { value: 'ruc', label: 'RUC' },
  { value: 'passport', label: 'Pasaporte' },
] as const;

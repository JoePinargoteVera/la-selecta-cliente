export type DecimalInput = number | string;

export interface UnitOfMeasure {
  id: string;
  code: string;
  name: string;
  symbol: string;
  dimension: string;
  decimal_precision: number;
}

export interface Product {
  id: string;
  company_id: string;
  name: string;
  description?: string | null;
  sku?: string | null;
  barcode?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  type: 'product' | 'service' | 'raw_material';
  base_unit_id?: string | null;
  base_unit?: UnitOfMeasure | null;
  track_inventory?: boolean;
  minimum_stock?: DecimalInput;
  allow_fractional_quantity?: boolean;
  track_batches?: boolean;
  track_expiration?: boolean;
  track_serial_numbers?: boolean;
  available_stock?: DecimalInput | null;
  active: boolean;
  tax_id?: string | null;
  tax_included?: boolean;
  tax?: {
    id: string;
    name: string;
    percentage: DecimalInput;
    sri_code?: string | null;
  } | null;
  price?: DecimalInput | null;
  cost?: DecimalInput | null;
  currency?: string | null;
  has_iva?: boolean | null;
  applies_iva?: boolean | null;
  taxable?: boolean | null;
  created_at?: string;
  updated_at?: string;
  images?: ProductImage[];
  promotions?: Array<{ id: string; name: string; kind: string; value: string; starts_at: string; ends_at: string }>;
}

export interface ProductImage {
  id: string;
  url: string;
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number;
}

export interface ProductPayload {
  company_id?: string;
  name: string;
  description?: string | null;
  sku?: string | null;
  barcode?: string | null;
  category_id?: string | null;
  type?: 'product' | 'service' | 'raw_material';
  base_unit_id?: string | null;
  track_inventory?: boolean;
  minimum_stock?: DecimalInput;
  allow_fractional_quantity?: boolean;
  track_batches?: boolean;
  track_expiration?: boolean;
  track_serial_numbers?: boolean;
  active?: boolean;
  default_discount_percent?: number | null;
  tax_id?: string | null;
  tax_included?: boolean;
  metadata?: Record<string, unknown> | null;
  price?: DecimalInput | null;
  price_type?: 'sale' | 'wholesale' | 'special' | null;
  price_starts_at?: string | null;
  price_ends_at?: string | null;
  currency?: string | null;
}

export interface ProductDeleteResponse {
  message?: string;
}

export interface ProductInventoryRow {
  id: string;
  product_id: string;
  warehouse_id?: string | null;
  warehouse_name?: string | null;
  stock: DecimalInput;
  reserved_stock: DecimalInput;
  available_stock: DecimalInput;
  min_stock?: DecimalInput | null;
  average_unit_cost: DecimalInput;
  inventory_value: DecimalInput;
  cost_is_estimated: boolean;
  cost_calculated_at?: string | null;
}

export interface ProductInventorySummary {
  stock: DecimalInput;
  reserved_stock: DecimalInput;
  available_stock: DecimalInput;
  min_stock?: DecimalInput | null;
  average_unit_cost: DecimalInput;
  inventory_value: DecimalInput;
  cost_is_estimated: boolean;
  rows: ProductInventoryRow[];
}

export type InventoryMovementType = 'in' | 'out' | 'adjustment' | 'shrinkage';
export type InventoryMovementFormType = InventoryMovementType | 'transfer';

export interface InventoryMovement {
  id: string;
  product_id: string;
  warehouse_id?: string | null;
  warehouse_name?: string | null;
  type: InventoryMovementType;
  quantity: DecimalInput;
  quantity_before?: DecimalInput | null;
  quantity_after?: DecimalInput | null;
  unit_cost?: DecimalInput | null;
  cost_total?: DecimalInput | null;
  cost_source?: string | null;
  cost_is_estimated: boolean;
  batch?: string | null;
  lot_allocations?: Array<{ batch_code: string; expires_on: string | null; quantity: DecimalInput }>;
  reason?: string | null;
  reference_id?: string | null;
  reference_type?: string | null;
  movement_date?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProductInventoryResponse {
  summary: ProductInventorySummary;
  movements: InventoryMovement[];
  lots: Array<{ id: string; warehouse_id: string; warehouse_name: string; batch_code: string; expires_on: string | null; quantity: DecimalInput }>;
}

export interface InventoryLotTrace {
  lot: { id: string; batch_code: string; expires_on: string | null; quantity: DecimalInput };
  rows: Array<{ id: number; direction: 'in' | 'out'; quantity: DecimalInput; movement_date: string; source: string; reference_id: string | null }>;
  current_page: number;
  last_page: number;
  total: number;
}

export interface InventoryMovementPayload {
  type: InventoryMovementFormType;
  quantity: DecimalInput;
  unit_cost?: DecimalInput | null;
  warehouse_id?: string | null;
  source_warehouse_id?: string | null;
  destination_warehouse_id?: string | null;
  batch?: string | null;
  expires_on?: string | null;
  reason?: string | null;
  movement_date?: string | null;
  min_stock?: DecimalInput | null;
  reserved_stock?: DecimalInput | null;
}

export interface InventoryTransferPayload {
  source_warehouse_id: string;
  destination_warehouse_id: string;
  quantity: DecimalInput;
  reason?: string | null;
}

export interface ProductionOutputPayload { product_id: string; quantity: DecimalInput; batch_code?: string | null; expires_on?: string | null; }
export interface ProductionOrderPayload {
  warehouse_id?: string | null;
  quantity: DecimalInput;
  outputs: ProductionOutputPayload[];
}

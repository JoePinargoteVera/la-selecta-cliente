export type InventoryStatus = 'all' | 'available' | 'low' | 'out';
export type DecimalInput = number | string;

export interface InventoryUnit {
  id: string;
  code: string;
  name: string;
  symbol: string;
  dimension: string;
  decimal_precision: number;
}

export interface InventoryRow {
  id: string;
  product_id: string;
  product_name: string;
  product_type?: 'product' | 'service' | 'raw_material';
  track_batches?: boolean;
  track_expiration?: boolean;
  category_id?: string | null;
  category_name?: string | null;
  sku: string | null;
  barcode: string | null;
  warehouse_id: string | null;
  warehouse_name: string | null;
  base_unit: InventoryUnit | null;
  stock: DecimalInput;
  reserved_stock: DecimalInput;
  available_stock: DecimalInput;
  min_stock: DecimalInput | null;
  average_unit_cost: DecimalInput;
  inventory_value: DecimalInput;
  cost_is_estimated: boolean;
  cost_calculated_at: string | null;
  status: Exclude<InventoryStatus, 'all'>;
}

export interface InventorySummary {
  stock: number;
  reserved_stock: number;
  available_stock: number;
  inventory_value: number;
  low_stock_count: number;
  out_of_stock_count: number;
  quantity_groups: Array<{
    unit_code: string;
    unit_name: string;
    unit_symbol: string;
    unit_dimension: string;
    unit_precision: number;
    stock: DecimalInput;
    reserved_stock: DecimalInput;
    available_stock: DecimalInput;
  }>;
}

export interface InventoryWarehouse {
  id: string;
  name: string;
}

export interface InventoryPagination {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface InventoryPayload {
  rows: InventoryRow[];
  summary: InventorySummary;
  warehouses: InventoryWarehouse[];
  pagination: InventoryPagination;
}

export interface InventoryQuery {
  search?: string;
  warehouse_id?: string;
  status?: InventoryStatus;
  page?: number;
  per_page?: number;
}

export interface Category {
  id: string;
  company_id: string;
  name: string;
  description: string;
  products_count: number;
  active: boolean;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

export interface CreateCategoryrequest {
  company_id?: string;
  name: string;
  description?: string | null;
  active?: boolean;
}

export type UpdateCategoryRequest = Partial<CreateCategoryrequest>;

export interface CategoryResponse {
  data: Category;
  message?: string;
}

export interface CategoryCollectionResponse {
  data: Category[];
  message?: string;
}

export interface CategoryDeleteResponse {
  message?: string;
}

export type CategoryQueryParams = Record<string, string | boolean | null | undefined>;

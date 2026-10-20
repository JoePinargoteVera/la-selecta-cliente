export interface ApiResponse<T> {
  success?: boolean;
  message?: string;
  data: T;
}

export interface ApiCollectionResponse<T> {
  success?: boolean;
  message?: string;
  data: T[];
}

export interface ApiPage<T> {
  data: T[];
  current_page: number;
  last_page: number;
  total: number;
  per_page: number;
}

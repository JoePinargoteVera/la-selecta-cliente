export interface Partner {
  id: string;
  company_id: string;
  name: string;
  type: string; //customer | supplier -> default "customer"
  roles?: Array<'customer' | 'supplier'>;
  identification?: string;
  identification_type: string; // ci | ruc | passport -> default "passport"
  phone?: string;
  email?: string;
  address?: string;
  active?: boolean; // ->default "true"
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  [key: string]: unknown;
}

export interface CreatePartnerRequest {
  company_id?: string;
  name: string;
  type: string;
  roles?: Array<'customer' | 'supplier'>;
  identification?: string;
  identification_type: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  active?: boolean;
}

export type UpdatePartnerRequest = Partial<CreatePartnerRequest>;

export interface PartnerResponse {
  data: Partner;
  message?: string;
}

export interface PartnerCollectionResponse {
  data: Partner[];
  message?: string;
}

export interface PartnerDeleteResponse {
  message?: string;
}

export type PartnerQueryParams = Record<string, string | number | boolean | null | undefined>;

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  company_name: string;
  company_ruc: string;
}

export interface InvitationInfo {
  email: string;
  company: { id: string; name: string };
  role: { id: string; name: string };
  expires_at: string;
}

export interface InvitationInfoResponse {
  data: InvitationInfo;
}

export interface AcceptInvitationRequest {
  token: string;
  name: string;
  password: string;
  password_confirmation: string;
}

export interface UserRole {
  id: string;
  name: string;
  permissions?: string[];
}

export interface User {
  id: string;
  company_id?: string;
  name: string;
  email: string;
  active?: boolean;
  date_of_birth?: string | null;
  phone?: string | null;
  created_at?: string | null;
  roles?: UserRole[];
  role_names?: string[];
  permissions?: string[];
  is_admin?: boolean;
}

export interface AuthResponse {
  expires_in?: number;
  user?: User;
  message?: string;
}

export interface RefreshTokenResponse {
  expires_in?: number;
  user?: User;
}

export interface MeResponse {
  data: User;
}

export interface MessageResponse {
  message: string;
}

export interface ProfileResponse extends MessageResponse {
  data: User;
}

export interface UpdateProfileRequest {
  name: string;
  email: string;
  date_of_birth: string | null;
  phone: string | null;
}

export interface UpdatePasswordRequest {
  current_password: string;
  password: string;
  password_confirmation: string;
}

export interface ApiError {
  message: string;
  errors?: Record<string, string[]>;
  statusCode: number;
}

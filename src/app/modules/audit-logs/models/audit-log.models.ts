export interface AuditLog {
  id: string;
  user_id?: string | null;
  user?: { id: string; name: string; email?: string | null } | null;
  action: string;
  table_name: string;
  record_id?: string | null;
  old_data?: Record<string, unknown> | unknown[] | null;
  new_data?: Record<string, unknown> | unknown[] | null;
  ip?: string | null;
  user_agent?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

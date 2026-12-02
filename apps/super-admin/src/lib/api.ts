import { getAccessToken } from './supabase';
import {
  BillingCycle,
  LeadStatus,
  OverviewResponse,
  PlanCode,
  PlatformAuditLog,
  SecurityEvent,
  SubscriptionStatus,
  TenantDetailResponse,
  TenantItem,
  TenantStatus,
  WebsiteLead,
} from '../types';

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Session administrateur expirée. Reconnectez-vous.');
  }

  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok || !json?.success) {
    throw new Error(json?.error || `Erreur serveur (HTTP ${res.status})`);
  }

  return json as T;
}

export function fetchOverview() {
  return apiFetch<{ success: true } & OverviewResponse>('/api/super-admin/overview');
}

export function fetchTenants() {
  return apiFetch<{ success: true; tenants: TenantItem[] }>('/api/super-admin/tenants');
}

export function createTenant(payload: {
  name: string;
  arabic_name?: string;
  slug: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  owner_email: string;
  owner_display_name: string;
  owner_password: string;
  plan_code: PlanCode;
  billing_cycle: BillingCycle;
  monthly_price_tnd: number;
  max_users: number;
  max_tanks: number;
  default_language: 'fr' | 'ar';
  enable_api_keys: boolean;
}) {
  return apiFetch<{ success: true; tenant: TenantItem; owner: { id: string; email: string } }>(
    '/api/super-admin/tenants',
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export function updateTenant(payload: {
  tenant_id: string;
  status?: TenantStatus;
  reason?: string;
  max_users?: number;
  max_tanks?: number;
  enable_api_keys?: boolean;
}) {
  return apiFetch<{ success: true; tenant: TenantItem }>('/api/super-admin/tenants', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function fetchTenantDetail(tenantId: string) {
  return apiFetch<{ success: true } & TenantDetailResponse>(
    `/api/super-admin/tenant-detail?tenantId=${encodeURIComponent(tenantId)}`
  );
}

export function updateSubscription(payload: {
  tenant_id: string;
  plan_code?: PlanCode;
  status?: SubscriptionStatus;
  billing_cycle?: BillingCycle;
  monthly_price_tnd?: number;
  current_period_end?: string | null;
  grace_period_days?: number;
  notes?: string;
  reason?: string;
}) {
  return apiFetch<{ success: true }>('/api/super-admin/subscriptions', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function requestAuditedSupportAccess(tenantId: string, reason: string) {
  return apiFetch<{
    success: true;
    snapshot: {
      tenant: any;
      settings: any;
      subscription: any;
      recentAuditLogs: any[];
      auditedBy: string;
      auditedAt: string;
      reason: string;
    };
  }>('/api/super-admin/support-access', {
    method: 'POST',
    body: JSON.stringify({ tenant_id: tenantId, reason }),
  });
}

export function createTenantApiKey(tenantId: string, name: string) {
  return apiFetch<{
    success: true;
    apiKey: any;
    rawSecretKey: string;
  }>('/api/super-admin/api-keys', {
    method: 'POST',
    body: JSON.stringify({ tenant_id: tenantId, name, scopes: ['movements:write'] }),
  });
}

export function revokeTenantApiKey(keyId: string, reason?: string) {
  return apiFetch<{ success: true }>('/api/super-admin/api-keys', {
    method: 'DELETE',
    body: JSON.stringify({ key_id: keyId, reason }),
  });
}

export function fetchPlatformLogs() {
  return apiFetch<{
    success: true;
    auditLogs: PlatformAuditLog[];
    securityEvents: SecurityEvent[];
    leads: WebsiteLead[];
  }>('/api/super-admin/logs');
}

export function updateLeadStatus(leadId: string, status: LeadStatus) {
  return apiFetch<{ success: true; lead: WebsiteLead }>('/api/super-admin/logs', {
    method: 'PATCH',
    body: JSON.stringify({ lead_id: leadId, status }),
  });
}

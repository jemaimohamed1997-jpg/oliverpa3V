export type TenantStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
export type PlanCode = 'TRIAL' | 'STARTER' | 'PRO' | 'ENTERPRISE';
export type SubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'SUSPENDED'
  | 'CANCELLED'
  | 'EXPIRED';
export type BillingCycle = 'MONTHLY' | 'ANNUAL' | 'CUSTOM';
export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'ARCHIVED';

export interface PlatformAdminProfile {
  id: string;
  auth_user_id: string;
  email: string;
  display_name: string;
  role: 'SUPER_ADMIN' | 'SUPPORT_ADMIN';
}

export interface TenantSubscription {
  id: string;
  tenant_id: string;
  plan_code: PlanCode;
  status: SubscriptionStatus;
  billing_cycle: BillingCycle;
  monthly_price_tnd: number;
  trial_ends_at?: string | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  grace_period_days: number;
  notes?: string | null;
}

export interface TenantSettings {
  tenant_id: string;
  max_users: number;
  max_tanks: number;
  enable_offline_sync: boolean;
  enable_api_keys: boolean;
  enable_realtime: boolean;
  default_language: 'fr' | 'ar';
}

export interface TenantItem {
  id: string;
  slug: string;
  name: string;
  arabic_name?: string | null;
  contact_email: string;
  contact_phone?: string | null;
  address?: string | null;
  status: TenantStatus;
  suspended_reason?: string | null;
  created_at: string;
  subscription: TenantSubscription | null;
  settings: TenantSettings | null;
  usersCount: number;
  activeUsersCount: number;
}

export interface TenantApiKey {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  is_active: boolean;
  last_used_at?: string | null;
  expires_at?: string | null;
  created_at: string;
  revoked_at?: string | null;
}

export interface TenantDetailResponse {
  tenant: TenantItem;
  subscription: TenantSubscription | null;
  settings: TenantSettings | null;
  users: Array<{
    id: string;
    email?: string | null;
    username: string;
    display_name: string;
    role: string;
    is_active: boolean;
    created_at: string;
  }>;
  apiKeys: TenantApiKey[];
  stats: {
    tanksCount: number;
    partiesCount: number;
    receptionsCount: number;
    operationsCount: number;
  };
}

export interface PlatformAuditLog {
  id: string;
  created_at: string;
  admin_email: string;
  action: string;
  target_tenant_id?: string | null;
  reason?: string | null;
  ip_address?: string | null;
  metadata?: Record<string, any>;
}

export interface SecurityEvent {
  id: string;
  created_at: string;
  tenant_id?: string | null;
  severity: 'INFO' | 'WARN' | 'HIGH' | 'CRITICAL';
  event_type: string;
  ip_address?: string | null;
  route?: string | null;
  details?: Record<string, any>;
}

export interface WebsiteLead {
  id: string;
  created_at: string;
  full_name: string;
  company_name?: string | null;
  email: string;
  phone?: string | null;
  product_interest: string;
  message: string;
  source_domain?: string | null;
  status: LeadStatus;
}

export interface OverviewResponse {
  admin: PlatformAdminProfile;
  kpis: {
    totalTenants: number;
    activeTenants: number;
    trialTenants: number;
    suspendedTenants: number;
    archivedTenants: number;
    mrrTnd: number;
    activeUsersCount: number;
    highSecurityCount: number;
    newLeadsCount: number;
  };
  recentAudits: PlatformAuditLog[];
  recentSecurityEvents: SecurityEvent[];
}

/**
 * Types for the Oliverpa SaaS ERP & Gestion de Stock module
 * STRICTLY PRESERVED AND PROTECTED: Cuves, Parties, Operations, TankMovements
 */
import type { PermissionMatrix } from '../lib/permissions';

export type TankDirection = 'IN' | 'OUT';

export type TenantStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
export type SubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'SUSPENDED'
  | 'CANCELLED'
  | 'EXPIRED';
export type PlanCode = 'TRIAL' | 'STARTER' | 'PRO' | 'ENTERPRISE';

export interface TenantInfo {
  id: string;
  slug: string;
  name: string;
  arabic_name?: string | null;
  legal_name?: string | null;
  tax_id?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  address?: string | null;
  status: TenantStatus;
  suspended_reason?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TenantSubscription {
  id: string;
  tenant_id: string;
  plan_code: PlanCode;
  status: SubscriptionStatus;
  billing_cycle?: 'MONTHLY' | 'ANNUAL' | 'CUSTOM';
  monthly_price_tnd: number;
  trial_ends_at?: string | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  grace_period_days?: number;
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
  features?: Record<string, unknown>;
}

export interface TenantContextData {
  profile: UserProfile;
  tenant: TenantInfo | null;
  subscription: TenantSubscription | null;
  tenant_settings: TenantSettings | null;
  accessible: boolean;
}

export interface Tank {
  id: string;
  tenant_id?: string | null;
  code: string;
  name: string;
  capacity: number;
  is_active: boolean;
  notes?: string | null;
  is_deleted?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Party {
  id: string;
  tenant_id?: string | null;
  code: string;
  name: string;
  phone?: string | null;
  notes?: string | null;
  is_active?: boolean;
  is_deleted?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TankAllocation {
  tank_id: string;
  quantity: number; // in Litres
}

export interface Operation {
  id: string;
  tenant_id?: string | null;
  doc_number: string; // e.g. BON-REC-2026-0001, BON-SOR-2026-0001, BON-TRF-2026-0001
  type: 'ENTREE' | 'SORTIE' | 'TRANSFERT';
  party_id: string;
  operator: string;
  total_quantity: number;
  notes?: string | null;
  status: 'VALIDE' | 'ANNULE';
  operation_date: string;
  created_at?: string;
  updated_at?: string;
  source_tank_id?: string;
  target_tank_id?: string;
  allocations?: TankAllocation[];
}

export interface TankMovement {
  id: string;
  tenant_id?: string | null;
  operation_id: string;
  tank_id: string;
  party_id: string;
  direction: TankDirection;
  quantity: number;
  notes?: string | null;
  created_at?: string;
}

export interface UserProfile {
  id: string;
  tenant_id?: string | null;
  auth_user_id?: string | null;
  email?: string | null;
  username: string;
  display_name: string;
  role: 'admin' | 'operateur';
  phone?: string | null;
  is_active: boolean;
  permissions?: PermissionMatrix;
  created_at?: string;
  updated_at?: string;
}

export interface AppSettings {
  id: string;
  tenant_id?: string | null;
  company_name: string;
  arabic_subtitle: string;
  phone: string;
  address: string;
  email?: string;
  website?: string;
  unit: string;
  threshold: number; // Filling threshold alert %
  oil_density: number; // Fixed 1.1 L/kg conversion reference
  default_milling_fee_per_kg: number; // e.g. 0.200 TND/kg
  logo_url?: string | null;
  settings_json?: Record<string, unknown>;
  updated_at?: string;
}

export interface TankStockDetail {
  tank: Tank;
  current_quantity: number;
  fill_percentage: number;
  remaining_capacity: number;
  is_alert: boolean;
  clients_breakdown: {
    party_id: string;
    party_name: string;
    party_code: string;
    quantity: number;
    percentage_of_tank: number;
  }[];
}

export interface ClientStockSummary {
  party: Party;
  total_quantity: number;
  tanks_distribution: {
    tank_id: string;
    tank_name: string;
    tank_code: string;
    quantity: number;
  }[];
  total_operations: number;
  last_operation_date?: string;
}

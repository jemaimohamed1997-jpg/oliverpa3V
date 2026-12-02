-- ============================================================================
-- NEXVISION / OLIVERPA SAAS — MIGRATION 002: MULTI-TENANT ERP SCHEMA
-- All 22 ERP business tables scoped by tenant_id UUID NOT NULL.
-- Zero single-tenant seed data; new tenants are provisioned cleanly via Super Admin.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CORE STOCK, SETTINGS & PROFILES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tanks (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    capacity NUMERIC(12, 2) NOT NULL CHECK (capacity > 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tanks_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS public.parties (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_parties_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS public.operations (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    doc_number TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('ENTREE', 'SORTIE', 'TRANSFERT')),
    party_id TEXT NOT NULL REFERENCES public.parties(id) ON DELETE RESTRICT,
    operator TEXT NOT NULL,
    total_quantity NUMERIC(12, 3) NOT NULL CHECK (total_quantity > 0),
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'VALIDE' CHECK (status IN ('VALIDE', 'ANNULE')),
    operation_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source_tank_id TEXT REFERENCES public.tanks(id) ON DELETE RESTRICT,
    target_tank_id TEXT REFERENCES public.tanks(id) ON DELETE RESTRICT,
    allocations JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_operations_tenant_doc UNIQUE (tenant_id, doc_number)
);

CREATE TABLE IF NOT EXISTS public.tank_movements (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    operation_id TEXT NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE,
    tank_id TEXT NOT NULL REFERENCES public.tanks(id) ON DELETE RESTRICT,
    party_id TEXT NOT NULL REFERENCES public.parties(id) ON DELETE RESTRICT,
    direction TEXT NOT NULL CHECK (direction IN ('IN', 'OUT')),
    quantity NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.movements (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    numero_bon TEXT,
    type_mouvement TEXT,
    cuve_id TEXT,
    client_id TEXT,
    quantite NUMERIC(12, 3),
    acidite NUMERIC(6, 3),
    date_mouvement TIMESTAMPTZ DEFAULT NOW(),
    motif TEXT,
    observations TEXT,
    utilisateur TEXT,
    est_annule BOOLEAN DEFAULT FALSE,
    motif_annulation TEXT,
    date_annulation TIMESTAMPTZ,
    type TEXT,
    quantity NUMERIC(12, 3),
    lot TEXT,
    reason TEXT,
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_settings (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_name TEXT NOT NULL DEFAULT 'OLIVERPA',
    arabic_subtitle TEXT NOT NULL DEFAULT 'أوليفيربا لإنتاج وتخزين زيت الزيتون',
    phone TEXT NOT NULL DEFAULT '+216 98 000 000',
    address TEXT NOT NULL DEFAULT 'Tunisie',
    unit TEXT NOT NULL DEFAULT 'L',
    threshold NUMERIC(5, 2) NOT NULL DEFAULT 85,
    oil_density NUMERIC(8, 4) NOT NULL DEFAULT 1.1,
    default_milling_fee_per_kg NUMERIC(10, 3) NOT NULL DEFAULT 0.200,
    logo_url TEXT,
    settings_json JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profiles (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    auth_user_id UUID UNIQUE,
    email TEXT,
    username TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'operateur' CHECK (role IN ('admin', 'operateur')),
    phone TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_profiles_tenant_username UNIQUE (tenant_id, username),
    CONSTRAINT uq_profiles_tenant_email UNIQUE (tenant_id, email)
);

-- ----------------------------------------------------------------------------
-- 2. DOCUMENT SEQUENCES (TENANT-SCOPED ATOMIC BON NUMBERING)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.document_sequences (
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    doc_type TEXT NOT NULL,
    doc_year INT NOT NULL,
    last_value INT NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, doc_type, doc_year)
);

-- ----------------------------------------------------------------------------
-- 3. OLIVE RECEPTIONS, PAYMENTS & MODIFICATION HISTORY
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.olive_receptions (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    ticket_number TEXT NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    party_id TEXT NOT NULL REFERENCES public.parties(id) ON DELETE RESTRICT,
    party_name TEXT NOT NULL,
    party_code TEXT,
    phone TEXT,
    vehicle_plate TEXT,
    driver_name TEXT,
    gross_weight_kg NUMERIC(10, 2) NOT NULL CHECK (gross_weight_kg >= 0),
    tare_weight_kg NUMERIC(10, 2) NOT NULL CHECK (tare_weight_kg >= 0),
    net_weight_kg NUMERIC(10, 2) NOT NULL CHECK (net_weight_kg >= 0),
    milling_fee_per_kg NUMERIC(10, 3) NOT NULL DEFAULT 0.200 CHECK (milling_fee_per_kg >= 0),
    total_milling_fee_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0.000 CHECK (total_milling_fee_tnd >= 0),
    paid_amount_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0.000 CHECK (paid_amount_tnd >= 0),
    remaining_amount_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0.000 CHECK (remaining_amount_tnd >= 0),
    payment_status TEXT NOT NULL DEFAULT 'IMPAYE' CHECK (payment_status IN ('PAYE', 'PARTIEL', 'IMPAYE')),
    status TEXT NOT NULL DEFAULT 'RECU' CHECK (status IN ('RECU', 'EN_FILE', 'EN_COURS', 'TERMINE')),
    notes TEXT,
    operator TEXT NOT NULL DEFAULT 'Opérateur',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_olive_receptions_tenant_ticket UNIQUE (tenant_id, ticket_number)
);

CREATE TABLE IF NOT EXISTS public.reception_payments (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    reception_id TEXT NOT NULL REFERENCES public.olive_receptions(id) ON DELETE CASCADE,
    ticket_number TEXT NOT NULL,
    party_name TEXT NOT NULL,
    amount_tnd NUMERIC(12, 3) NOT NULL CHECK (amount_tnd > 0),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('ESPECES', 'CHEQUE', 'VIREMENT', 'NATURE')),
    reference TEXT,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    operator TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.receipt_modification_history (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    doc_type TEXT NOT NULL CHECK (doc_type IN ('BON-OLV', 'BON-REC')),
    record_id TEXT NOT NULL,
    doc_number TEXT NOT NULL,
    modified_by_user_id TEXT NOT NULL,
    modified_by_name TEXT NOT NULL,
    reason TEXT NOT NULL,
    before_data JSONB NOT NULL,
    after_data JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. PRODUCTION BATCHES (TRITURATION: 1 KG = 1.1 L)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.production_batches (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    ticket_number TEXT NOT NULL,
    reception_id TEXT NOT NULL REFERENCES public.olive_receptions(id) ON DELETE RESTRICT,
    reception_ticket TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES public.parties(id) ON DELETE RESTRICT,
    party_name TEXT NOT NULL,
    party_code TEXT,
    olives_net_kg NUMERIC(10, 2) NOT NULL CHECK (olives_net_kg > 0),
    press_line TEXT DEFAULT '',
    oil_input_unit TEXT NOT NULL DEFAULT 'KG' CHECK (oil_input_unit IN ('KG', 'L')),
    oil_quantity_entered NUMERIC(12, 3) NOT NULL CHECK (oil_quantity_entered >= 0),
    oil_density NUMERIC(8, 4) NOT NULL DEFAULT 1.1,
    oil_quantity_kg NUMERIC(12, 3) NOT NULL CHECK (oil_quantity_kg >= 0),
    oil_quantity_litres NUMERIC(12, 3) NOT NULL CHECK (oil_quantity_litres >= 0),
    yield_percentage NUMERIC(8, 3) NOT NULL DEFAULT 0,
    yield_litres_per_100kg NUMERIC(8, 3) NOT NULL DEFAULT 0,
    grignons_estimated_kg NUMERIC(10, 2) NOT NULL DEFAULT 0,
    milling_fee_rate NUMERIC(10, 3) NOT NULL DEFAULT 0,
    milling_fee_mode TEXT NOT NULL DEFAULT 'ESPECES',
    milling_fee_total_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0,
    milling_fee_paid BOOLEAN NOT NULL DEFAULT FALSE,
    operator TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'EN_ATTENTE' CHECK (status IN ('EN_ATTENTE', 'EN_COURS', 'CONFIRME')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    is_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    confirmed_by TEXT,
    confirmed_at TIMESTAMPTZ,
    oil_destination TEXT NOT NULL DEFAULT 'NON_DEFINI' CHECK (oil_destination IN ('SORTIE_CLIENT', 'STOCKAGE_CUVE', 'NON_DEFINI')),
    destination_tank_id TEXT REFERENCES public.tanks(id) ON DELETE RESTRICT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_production_batches_tenant_ticket UNIQUE (tenant_id, ticket_number)
);

-- ----------------------------------------------------------------------------
-- 5. GRIGNONS, PURCHASES, SALES VOUCHERS, EXPENSES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.grignon_sales (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    doc_number TEXT NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    buyer_name TEXT NOT NULL,
    truck_plate TEXT,
    driver_name TEXT,
    gross_weight_kg NUMERIC(10, 2) NOT NULL CHECK (gross_weight_kg >= 0),
    tare_weight_kg NUMERIC(10, 2) NOT NULL CHECK (tare_weight_kg >= 0),
    net_weight_kg NUMERIC(10, 2) NOT NULL CHECK (net_weight_kg >= 0),
    net_weight_tonnes NUMERIC(10, 4) NOT NULL CHECK (net_weight_tonnes >= 0),
    price_unit TEXT NOT NULL DEFAULT 'KG' CHECK (price_unit IN ('TONNE', 'KG')),
    unit_price_per_tonne_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (unit_price_per_tonne_tnd >= 0),
    unit_price_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (unit_price_tnd >= 0),
    total_price_tnd NUMERIC(12, 3) NOT NULL CHECK (total_price_tnd >= 0),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('ESPECES', 'CHEQUE', 'VIREMENT', 'A_TERME')),
    payment_status TEXT NOT NULL CHECK (payment_status IN ('PAYE', 'IMPAYE')),
    operator TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_grignon_sales_tenant_doc UNIQUE (tenant_id, doc_number)
);

CREATE TABLE IF NOT EXISTS public.purchases (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    doc_number TEXT NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    supplier_name TEXT NOT NULL,
    supplier_phone TEXT,
    item_type TEXT NOT NULL CHECK (item_type IN ('OLIVES', 'HUILE_VRAC')),
    quantity NUMERIC(12, 2) NOT NULL CHECK (quantity > 0),
    unit_price_tnd NUMERIC(12, 3) NOT NULL CHECK (unit_price_tnd >= 0),
    total_price_tnd NUMERIC(12, 3) NOT NULL CHECK (total_price_tnd >= 0),
    paid_amount_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0.000 CHECK (paid_amount_tnd >= 0),
    remaining_amount_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0.000 CHECK (remaining_amount_tnd >= 0),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('ESPECES', 'CHEQUE', 'VIREMENT', 'A_TERME')),
    payment_status TEXT NOT NULL DEFAULT 'IMPAYE' CHECK (payment_status IN ('PAYE', 'PARTIEL', 'IMPAYE')),
    operator TEXT NOT NULL,
    destination_tank_id TEXT REFERENCES public.tanks(id) ON DELETE RESTRICT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_purchases_tenant_doc UNIQUE (tenant_id, doc_number)
);

CREATE TABLE IF NOT EXISTS public.purchase_payments (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    purchase_id TEXT NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
    doc_number TEXT NOT NULL,
    supplier_name TEXT NOT NULL,
    amount_tnd NUMERIC(12, 3) NOT NULL CHECK (amount_tnd > 0),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('ESPECES', 'CHEQUE', 'VIREMENT', 'A_TERME')),
    reference TEXT,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    operator TEXT NOT NULL DEFAULT 'Opérateur',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sales_vouchers (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    doc_number TEXT NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    client_name TEXT NOT NULL,
    client_phone TEXT,
    client_id_number TEXT,
    tax_id TEXT,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_price_tnd NUMERIC(12, 3) NOT NULL CHECK (total_price_tnd >= 0),
    paid_amount_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0.000 CHECK (paid_amount_tnd >= 0),
    remaining_amount_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0.000 CHECK (remaining_amount_tnd >= 0),
    payment_status TEXT NOT NULL DEFAULT 'IMPAYE' CHECK (payment_status IN ('PAYE', 'PARTIEL', 'IMPAYE')),
    paid_at TIMESTAMPTZ,
    paid_by TEXT,
    operator TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_sales_vouchers_tenant_doc UNIQUE (tenant_id, doc_number)
);

CREATE TABLE IF NOT EXISTS public.sales_voucher_payments (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    voucher_id TEXT NOT NULL REFERENCES public.sales_vouchers(id) ON DELETE CASCADE,
    doc_number TEXT NOT NULL,
    client_name TEXT NOT NULL,
    client_phone TEXT,
    amount_tnd NUMERIC(12, 3) NOT NULL CHECK (amount_tnd > 0),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('ESPECES', 'CHEQUE', 'VIREMENT', 'A_TERME')),
    reference TEXT,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    operator TEXT NOT NULL DEFAULT 'Opérateur',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.expenses (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    category TEXT NOT NULL CHECK (category IN ('ENERGIE_ELECTRICITE', 'MAIN_DOEUVRE', 'MAINTENANCE_PIECES', 'EAU_ASSAINISSEMENT', 'TRANSPORT', 'DIVERS')),
    label TEXT NOT NULL,
    amount_tnd NUMERIC(12, 3) NOT NULL CHECK (amount_tnd > 0),
    beneficiary TEXT,
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('ESPECES', 'CHEQUE', 'VIREMENT')),
    operator TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. PERSONNEL & PAYROLL
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.employees (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    full_name TEXT NOT NULL,
    phone TEXT,
    role_title TEXT NOT NULL DEFAULT 'Ouvrier Huilerie',
    base_salary_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (base_salary_tnd >= 0),
    hire_date DATE NOT NULL DEFAULT CURRENT_DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_employees_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS public.salary_advances (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    doc_number TEXT NOT NULL,
    employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    employee_name TEXT NOT NULL,
    amount_tnd NUMERIC(12, 3) NOT NULL CHECK (amount_tnd > 0),
    advance_date DATE NOT NULL DEFAULT CURRENT_DATE,
    period_month TEXT NOT NULL,
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('ESPECES', 'CHEQUE', 'VIREMENT')),
    operator TEXT NOT NULL,
    notes TEXT,
    is_settled BOOLEAN NOT NULL DEFAULT FALSE,
    settlement_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_salary_advances_tenant_doc UNIQUE (tenant_id, doc_number)
);

CREATE TABLE IF NOT EXISTS public.salary_payments (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    doc_number TEXT NOT NULL,
    employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    employee_name TEXT NOT NULL,
    period_month TEXT NOT NULL,
    base_salary_tnd NUMERIC(12, 3) NOT NULL CHECK (base_salary_tnd >= 0),
    total_advances_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (total_advances_tnd >= 0),
    previous_payments_tnd NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (previous_payments_tnd >= 0),
    net_paid_tnd NUMERIC(12, 3) NOT NULL CHECK (net_paid_tnd >= 0),
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('ESPECES', 'CHEQUE', 'VIREMENT')),
    operator TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_salary_payments_tenant_doc UNIQUE (tenant_id, doc_number),
    CONSTRAINT uq_salary_payment_tenant_emp_month UNIQUE (tenant_id, employee_id, period_month)
);

-- ----------------------------------------------------------------------------
-- 7. TENANT AUDIT LOGS (IMMUTABLE APPEND-ONLY)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    user_id TEXT,
    user_name TEXT NOT NULL,
    action TEXT NOT NULL,
    module TEXT NOT NULL,
    record_id TEXT,
    details TEXT NOT NULL
);

-- ----------------------------------------------------------------------------
-- 8. COMPOSITE TENANT-SCOPED INDEXES
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_tanks_tenant ON public.tanks (tenant_id, is_deleted, code);
CREATE INDEX IF NOT EXISTS idx_parties_tenant ON public.parties (tenant_id, is_deleted, name);
CREATE INDEX IF NOT EXISTS idx_operations_tenant_date ON public.operations (tenant_id, operation_date DESC);
CREATE INDEX IF NOT EXISTS idx_tank_movements_tenant_op ON public.tank_movements (tenant_id, operation_id);
CREATE INDEX IF NOT EXISTS idx_tank_movements_tenant_tank ON public.tank_movements (tenant_id, tank_id);
CREATE INDEX IF NOT EXISTS idx_tank_movements_tenant_party ON public.tank_movements (tenant_id, party_id);
CREATE INDEX IF NOT EXISTS idx_profiles_tenant ON public.profiles (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_profiles_auth_user ON public.profiles (auth_user_id);
CREATE INDEX IF NOT EXISTS idx_receptions_tenant_date ON public.olive_receptions (tenant_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_receptions_tenant_status ON public.olive_receptions (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_receptions_tenant_party ON public.olive_receptions (tenant_id, party_id);
CREATE INDEX IF NOT EXISTS idx_payments_tenant_rec ON public.reception_payments (tenant_id, reception_id);
CREATE INDEX IF NOT EXISTS idx_mod_history_tenant ON public.receipt_modification_history (tenant_id, doc_type, record_id);
CREATE INDEX IF NOT EXISTS idx_prod_batches_tenant_status ON public.production_batches (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_prod_batches_tenant_party ON public.production_batches (tenant_id, party_id);
CREATE INDEX IF NOT EXISTS idx_grignon_sales_tenant_date ON public.grignon_sales (tenant_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_purchases_tenant_date ON public.purchases (tenant_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_payments_tenant_p ON public.purchase_payments (tenant_id, purchase_id);
CREATE INDEX IF NOT EXISTS idx_sales_vouchers_tenant_date ON public.sales_vouchers (tenant_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_voucher_payments_tenant_v ON public.sales_voucher_payments (tenant_id, voucher_id);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant_date ON public.expenses (tenant_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_employees_tenant ON public.employees (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_salary_adv_tenant_emp ON public.salary_advances (tenant_id, employee_id, period_month);
CREATE INDEX IF NOT EXISTS idx_salary_pay_tenant_emp ON public.salary_payments (tenant_id, employee_id, period_month);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_ts ON public.audit_logs (tenant_id, timestamp DESC);

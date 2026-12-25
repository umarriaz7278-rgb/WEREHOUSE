-- VaultWMS — Multi-Tenant 3PL Warehouse Management System Schema
-- Designed for Supabase PostgreSQL with Row-Level Security (RLS) and strict tenant isolation.
-- Note: Stored customer goods belong strictly to their respective Parties, never to warehouse-owned inventory.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. SAAS PLATFORM: COMPANIES, SUBSCRIPTIONS, INVITATIONS, USERS
-- ============================================================================

CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  logo_url TEXT,
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  country TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'PKR',
  date_format TEXT NOT NULL DEFAULT 'YYYY-MM-DD',
  default_language TEXT NOT NULL DEFAULT 'en' CHECK (default_language IN ('en', 'ur')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  allow_additional_users BOOLEAN NOT NULL DEFAULT FALSE,
  max_users INTEGER NOT NULL DEFAULT 1,
  receipt_prefixes JSONB NOT NULL DEFAULT '{"inward":"INW","dispatch":"DSP","payment":"PAY","transfer":"TRF","storage":"STG","party":"PTY","supplier":"SUP"}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  plan_name TEXT NOT NULL CHECK (plan_name IN ('monthly', 'yearly', 'custom')),
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'expired', 'suspended')),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  start_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invitation_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  company_name_hint TEXT DEFAULT '',
  customer_email TEXT DEFAULT '',
  customer_phone TEXT DEFAULT '',
  plan_name TEXT NOT NULL DEFAULT 'monthly' CHECK (plan_name IN ('monthly', 'yearly', 'custom')),
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN (
    'super_admin',
    'company_admin',
    'warehouse_manager',
    'accountant',
    'inward_operator',
    'dispatch_operator',
    'viewer'
  )),
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, username)
);

-- ============================================================================
-- 2. MASTER DATA: WAREHOUSES, LOCATIONS, PARTIES, SUPPLIERS, ITEMS, SETTINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  location TEXT DEFAULT '',
  address TEXT DEFAULT '',
  manager_name TEXT DEFAULT '',
  contact_number TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, code)
);

CREATE TABLE IF NOT EXISTS warehouse_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  location_type TEXT NOT NULL CHECK (location_type IN ('section', 'rack', 'shelf', 'bin')),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  parent_location_id UUID REFERENCES warehouse_locations(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  UNIQUE (warehouse_id, code)
);

CREATE TABLE IF NOT EXISTS parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  party_code TEXT NOT NULL,
  name TEXT NOT NULL,
  contact_person TEXT DEFAULT '',
  mobile TEXT NOT NULL,
  whatsapp TEXT DEFAULT '',
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  email TEXT DEFAULT '',
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  remarks TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, party_code)
);

CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  supplier_code TEXT NOT NULL,
  name TEXT NOT NULL,
  contact_number TEXT DEFAULT '',
  address TEXT DEFAULT '',
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  remarks TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, supplier_code)
);

CREATE TABLE IF NOT EXISTS items_master (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  item_code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'General',
  default_unit TEXT NOT NULL DEFAULT 'Carton',
  barcode TEXT DEFAULT '',
  description TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (company_id, item_code)
);

CREATE TABLE IF NOT EXISTS cash_bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('cash', 'bank')),
  account_number TEXT DEFAULT '',
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS storage_rate_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  party_id UUID REFERENCES parties(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN (
    'per_carton_per_day',
    'per_pallet_per_day',
    'per_container_per_day',
    'per_sqft_per_day',
    'fixed_monthly'
  )),
  rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  unit_label TEXT DEFAULT 'Carton',
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- ============================================================================
-- 3. CORE OPERATIONS: INWARD, STOCK LOTS, DISPATCH, TRANSFERS, ADJUSTMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS inward_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  receipt_number TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL,
  party_id UUID NOT NULL REFERENCES parties(id),
  supplier_id UUID REFERENCES suppliers(id),
  vehicle_number TEXT NOT NULL,
  container_number TEXT NOT NULL,
  driver_name TEXT DEFAULT '',
  driver_mobile TEXT DEFAULT '',
  transport_company TEXT DEFAULT '',
  primary_warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  remarks TEXT DEFAULT '',
  total_quantity NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_expenses NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'cancelled')),
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, receipt_number)
);

CREATE TABLE IF NOT EXISTS inward_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  inward_receipt_id UUID NOT NULL REFERENCES inward_receipts(id) ON DELETE CASCADE,
  item_id UUID REFERENCES items_master(id),
  item_name TEXT NOT NULL,
  item_code TEXT NOT NULL,
  description TEXT DEFAULT '',
  quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL,
  supplier_id UUID REFERENCES suppliers(id),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  location_id UUID REFERENCES warehouse_locations(id),
  reference_rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  allocated_expense NUMERIC(14,2) NOT NULL DEFAULT 0,
  per_unit_expense NUMERIC(14,4) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS inward_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  inward_receipt_id UUID NOT NULL REFERENCES inward_receipts(id) ON DELETE CASCADE,
  expense_name TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
  description TEXT DEFAULT '',
  allocation_method TEXT NOT NULL CHECK (allocation_method IN ('overall', 'specific_item', 'distributed')),
  related_inward_item_id UUID REFERENCES inward_items(id) ON DELETE SET NULL,
  billable_to_party BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS stock_lots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  inward_receipt_id UUID NOT NULL REFERENCES inward_receipts(id),
  inward_item_id UUID NOT NULL REFERENCES inward_items(id),
  party_id UUID NOT NULL REFERENCES parties(id),
  supplier_id UUID REFERENCES suppliers(id),
  container_number TEXT NOT NULL,
  item_code TEXT NOT NULL,
  item_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  location_id UUID REFERENCES warehouse_locations(id),
  received_qty NUMERIC(14,3) NOT NULL CHECK (received_qty >= 0),
  dispatched_qty NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (dispatched_qty >= 0),
  returned_qty NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (returned_qty >= 0),
  damaged_qty NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (damaged_qty >= 0),
  available_qty NUMERIC(14,3) NOT NULL CHECK (available_qty >= 0),
  received_at TIMESTAMPTZ NOT NULL,
  barcode TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dispatch_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  receipt_number TEXT NOT NULL,
  dispatched_at TIMESTAMPTZ NOT NULL,
  party_id UUID NOT NULL REFERENCES parties(id),
  inward_receipt_id UUID NOT NULL REFERENCES inward_receipts(id),
  container_number TEXT NOT NULL,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  vehicle_number TEXT NOT NULL,
  driver_name TEXT DEFAULT '',
  driver_mobile TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  total_dispatched_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_expenses NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'cancelled')),
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, receipt_number)
);

CREATE TABLE IF NOT EXISTS dispatch_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  dispatch_receipt_id UUID NOT NULL REFERENCES dispatch_receipts(id) ON DELETE CASCADE,
  stock_lot_id UUID NOT NULL REFERENCES stock_lots(id),
  item_code TEXT NOT NULL,
  item_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  dispatch_qty NUMERIC(14,3) NOT NULL CHECK (dispatch_qty > 0),
  remaining_after_dispatch NUMERIC(14,3) NOT NULL CHECK (remaining_after_dispatch >= 0)
);

CREATE TABLE IF NOT EXISTS dispatch_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  dispatch_receipt_id UUID NOT NULL REFERENCES dispatch_receipts(id) ON DELETE CASCADE,
  expense_name TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
  description TEXT DEFAULT '',
  related_item_name TEXT DEFAULT '',
  billable_to_party BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS stock_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  transfer_number TEXT NOT NULL,
  transferred_at TIMESTAMPTZ NOT NULL,
  source_lot_id UUID NOT NULL REFERENCES stock_lots(id),
  target_lot_id UUID REFERENCES stock_lots(id),
  party_id UUID NOT NULL REFERENCES parties(id),
  from_warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  from_location_id UUID REFERENCES warehouse_locations(id),
  to_warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  to_location_id UUID REFERENCES warehouse_locations(id),
  quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
  remarks TEXT DEFAULT '',
  created_by UUID REFERENCES app_users(id),
  UNIQUE (company_id, transfer_number)
);

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  adjustment_number TEXT NOT NULL,
  adjusted_at TIMESTAMPTZ NOT NULL,
  stock_lot_id UUID NOT NULL REFERENCES stock_lots(id),
  party_id UUID NOT NULL REFERENCES parties(id),
  adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('return', 'damaged', 'missing', 'adjustment')),
  quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
  reason TEXT NOT NULL,
  attachment_note TEXT DEFAULT '',
  authorized_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, adjustment_number)
);

-- ============================================================================
-- 4. FINANCIALS: LEDGER, PAYMENTS, STORAGE BILLING, INCOME & EXPENSES
-- ============================================================================

CREATE TABLE IF NOT EXISTS party_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  party_id UUID NOT NULL REFERENCES parties(id),
  entry_date TIMESTAMPTZ NOT NULL,
  receipt_number TEXT NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN (
    'opening_balance',
    'inward_charges',
    'outward_charges',
    'storage_charges',
    'other_service_charges',
    'payment_received',
    'adjustment',
    'reversal'
  )),
  reference_id UUID,
  description TEXT NOT NULL,
  debit NUMERIC(14,2) NOT NULL DEFAULT 0,
  credit NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  receipt_number TEXT NOT NULL,
  party_id UUID NOT NULL REFERENCES parties(id),
  payment_date TIMESTAMPTZ NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'bank_transfer', 'cheque', 'other')),
  account_id UUID NOT NULL REFERENCES cash_bank_accounts(id),
  transaction_reference TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  ledger_entry_id UUID REFERENCES party_ledger_entries(id),
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'cancelled')),
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, receipt_number)
);

CREATE TABLE IF NOT EXISTS storage_billing_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bill_number TEXT NOT NULL,
  party_id UUID NOT NULL REFERENCES parties(id),
  stock_lot_id UUID REFERENCES stock_lots(id),
  method TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  billed_quantity NUMERIC(14,3) NOT NULL,
  days_count INTEGER NOT NULL,
  rate NUMERIC(14,2) NOT NULL,
  total_amount NUMERIC(14,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'cancelled')),
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, bill_number)
);

CREATE TABLE IF NOT EXISTS income_expense_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  entry_date TIMESTAMPTZ NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('income', 'expense')),
  category TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
  account_id UUID REFERENCES cash_bank_accounts(id),
  description TEXT NOT NULL,
  reference_number TEXT DEFAULT '',
  is_auto_billed_service BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES app_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. SECURITY & AUDIT: PAGE SECURITY, ACTIVITY LOG
-- ============================================================================

CREATE TABLE IF NOT EXISTS page_security_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  password_hash TEXT NOT NULL DEFAULT '',
  salt TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES app_users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, module_key)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID REFERENCES app_users(id),
  username TEXT NOT NULL,
  user_role TEXT NOT NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. ROW LEVEL SECURITY (TENANT ISOLATION)
-- ============================================================================

CREATE OR REPLACE FUNCTION current_user_company_id()
RETURNS UUID AS $$
  SELECT company_id FROM app_users WHERE auth_user_id = auth.uid() LIMIT 1;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM app_users WHERE auth_user_id = auth.uid() AND role = 'super_admin' AND is_active = TRUE
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE warehouse_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE items_master ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage_rate_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE inward_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE inward_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inward_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE party_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage_billing_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE income_expense_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE page_security_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

-- Example tenant isolation policies applied uniformly across tenant-owned tables:
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'warehouses', 'warehouse_locations', 'parties', 'suppliers', 'items_master',
    'cash_bank_accounts', 'storage_rate_rules', 'inward_receipts', 'inward_items',
    'inward_expenses', 'stock_lots', 'dispatch_receipts', 'dispatch_items',
    'dispatch_expenses', 'stock_transfers', 'stock_adjustments',
    'party_ledger_entries', 'payment_receipts', 'storage_billing_records',
    'income_expense_entries', 'page_security_rules', 'activity_logs'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (is_super_admin() OR company_id = current_user_company_id()) WITH CHECK (is_super_admin() OR company_id = current_user_company_id());',
      tbl, tbl
    );
  END LOOP;
END $$;

CREATE POLICY companies_isolation ON companies
  USING (is_super_admin() OR id = current_user_company_id())
  WITH CHECK (is_super_admin());

CREATE POLICY subscriptions_isolation ON subscriptions
  USING (is_super_admin() OR company_id = current_user_company_id())
  WITH CHECK (is_super_admin());

CREATE POLICY invitations_super_admin ON invitation_links
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

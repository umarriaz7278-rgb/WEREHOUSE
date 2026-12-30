-- VaultWMS — SaaS Subscription Enforcement & Security Hardening
-- Run this migration once in Supabase SQL Editor after 001 and 002.

-- 1. Server-side check: Is a company allowed to access its operational workspace?
CREATE OR REPLACE FUNCTION public.is_company_subscription_active(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.companies c
    JOIN LATERAL (
      SELECT s.status, s.is_enabled, s.expiry_date
      FROM public.subscriptions s
      WHERE s.company_id = c.id
      ORDER BY s.created_at DESC
      LIMIT 1
    ) latest_sub ON TRUE
    WHERE c.id = target_company_id
      AND c.status = 'active'
      AND latest_sub.is_enabled = TRUE
      AND latest_sub.status = 'active'
      AND latest_sub.expiry_date >= CURRENT_DATE
  );
$$;

REVOKE ALL ON FUNCTION public.is_company_subscription_active(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_company_subscription_active(UUID) TO authenticated;

-- 2. Prevent tenant users from tampering with SaaS-controlled company columns
CREATE OR REPLACE FUNCTION public.protect_company_saas_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
    NEW.company_code := OLD.company_code;
    NEW.status := OLD.status;
    NEW.allow_additional_users := OLD.allow_additional_users;
    NEW.max_users := OLD.max_users;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_company_saas_fields ON public.companies;
CREATE TRIGGER trg_protect_company_saas_fields
  BEFORE UPDATE ON public.companies
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_company_saas_fields();

-- 3. Harden companies RLS: clients can read/update their own settings only;
--    only super_admin can create/delete companies.
DROP POLICY IF EXISTS companies_isolation ON public.companies;
DROP POLICY IF EXISTS companies_select_isolation ON public.companies;
DROP POLICY IF EXISTS companies_insert_super_admin ON public.companies;
DROP POLICY IF EXISTS companies_update_isolation ON public.companies;
DROP POLICY IF EXISTS companies_delete_super_admin ON public.companies;

CREATE POLICY companies_select_isolation
  ON public.companies
  FOR SELECT
  USING (public.is_super_admin() OR id = public.current_user_company_id());

CREATE POLICY companies_insert_super_admin
  ON public.companies
  FOR INSERT
  WITH CHECK (public.is_super_admin());

CREATE POLICY companies_update_isolation
  ON public.companies
  FOR UPDATE
  USING (public.is_super_admin() OR id = public.current_user_company_id())
  WITH CHECK (public.is_super_admin() OR id = public.current_user_company_id());

CREATE POLICY companies_delete_super_admin
  ON public.companies
  FOR DELETE
  USING (public.is_super_admin());

-- 4. Harden subscriptions RLS: clients can ONLY read their own subscription;
--    only super_admin can insert/update/delete subscriptions.
DROP POLICY IF EXISTS subscriptions_isolation ON public.subscriptions;
DROP POLICY IF EXISTS subscriptions_select_isolation ON public.subscriptions;
DROP POLICY IF EXISTS subscriptions_write_super_admin ON public.subscriptions;

CREATE POLICY subscriptions_select_isolation
  ON public.subscriptions
  FOR SELECT
  USING (public.is_super_admin() OR company_id = public.current_user_company_id());

CREATE POLICY subscriptions_write_super_admin
  ON public.subscriptions
  FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 5. Enforce active subscription on company_workspace_state (real server-side lock!)
DROP POLICY IF EXISTS company_workspace_state_tenant_isolation ON public.company_workspace_state;
CREATE POLICY company_workspace_state_tenant_isolation
  ON public.company_workspace_state
  FOR ALL
  USING (
    public.is_super_admin()
    OR (
      company_id = public.current_user_company_id()
      AND public.is_company_subscription_active(company_id)
    )
  )
  WITH CHECK (
    public.is_super_admin()
    OR (
      company_id = public.current_user_company_id()
      AND public.is_company_subscription_active(company_id)
    )
  );

-- 6. Allow super_admin to read/write SaaS platform activity logs
DROP POLICY IF EXISTS tenant_isolation_activity_logs ON public.activity_logs;
DROP POLICY IF EXISTS activity_logs_select_policy ON public.activity_logs;
DROP POLICY IF EXISTS activity_logs_insert_policy ON public.activity_logs;

CREATE POLICY activity_logs_select_policy
  ON public.activity_logs
  FOR SELECT
  USING (
    public.is_super_admin()
    OR company_id = public.current_user_company_id()
  );

CREATE POLICY activity_logs_insert_policy
  ON public.activity_logs
  FOR INSERT
  WITH CHECK (
    public.is_super_admin()
    OR company_id = public.current_user_company_id()
  );

GRANT SELECT, INSERT ON public.activity_logs TO authenticated;

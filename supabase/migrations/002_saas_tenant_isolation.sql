ALTER TABLE public.app_users
  ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE public.app_users
  ADD COLUMN IF NOT EXISTS password_salt TEXT;

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS dynamic_categories JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS app_users_username_case_insensitive
  ON public.app_users (lower(username));

CREATE OR REPLACE FUNCTION public.current_user_company_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT company_id
  FROM public.app_users
  WHERE auth_user_id = auth.uid()
    AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users
    WHERE auth_user_id = auth.uid()
      AND role = 'super_admin'
      AND is_active = TRUE
  );
$$;

REVOKE ALL ON FUNCTION public.current_user_company_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_company_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

DROP POLICY IF EXISTS app_users_read_self_or_super_admin ON public.app_users;
CREATE POLICY app_users_read_self_or_super_admin
  ON public.app_users
  FOR SELECT
  USING (auth_user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS companies_isolation ON public.companies;
CREATE POLICY companies_isolation
  ON public.companies
  FOR ALL
  USING (public.is_super_admin() OR id = public.current_user_company_id())
  WITH CHECK (public.is_super_admin() OR id = public.current_user_company_id());

CREATE TABLE IF NOT EXISTS public.company_workspace_state (
  company_id UUID PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.company_workspace_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS company_workspace_state_tenant_isolation ON public.company_workspace_state;
CREATE POLICY company_workspace_state_tenant_isolation
  ON public.company_workspace_state
  FOR ALL
  USING (
    public.is_super_admin()
    OR company_id = public.current_user_company_id()
  )
  WITH CHECK (
    public.is_super_admin()
    OR company_id = public.current_user_company_id()
  );

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.company_workspace_state
  TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.companies, public.subscriptions
  TO authenticated;

GRANT SELECT
  ON public.app_users
  TO authenticated;

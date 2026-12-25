-- First create the owner in Supabase Dashboard > Authentication > Users > Add user.
-- Then replace the four values below with that Auth user's UUID and profile details.
-- Keep the password only in Supabase Auth; never put it in this SQL file.

INSERT INTO public.app_users (
  auth_user_id,
  company_id,
  username,
  full_name,
  email,
  phone,
  password_hash,
  password_salt,
  role,
  permissions,
  is_active
)
VALUES (
  'REPLACE_WITH_AUTH_USER_UUID'::uuid,
  NULL,
  'REPLACE_WITH_OWNER_USERNAME',
  'REPLACE_WITH_OWNER_NAME',
  'REPLACE_WITH_AUTH_EMAIL',
  '',
  NULL,
  NULL,
  'super_admin',
  '{
    "createReceipts": true,
    "editReceipts": true,
    "cancelRecords": true,
    "stockAdjustments": true,
    "paymentCollection": true,
    "viewFinancials": true,
    "exportReports": true,
    "manageSettings": true,
    "manageSecurity": true,
    "manageBackup": true
  }'::jsonb,
  TRUE
)
ON CONFLICT (auth_user_id) DO UPDATE
SET company_id = NULL,
    username = EXCLUDED.username,
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    role = 'super_admin',
    permissions = EXCLUDED.permissions,
    is_active = TRUE;

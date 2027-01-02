import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const authEmailForUsername = (username: string) =>
  `${username.trim().toLowerCase()}@login.vaultwms.invalid`;

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  const authorization = request.headers.get('Authorization');
  const token = authorization?.replace(/^Bearer\s+/i, '');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!token || !supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server authentication is not configured.' }, 500);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: authResult, error: authError } = await admin.auth.getUser(token);
  if (authError || !authResult.user) return jsonResponse({ error: 'Authentication required.' }, 401);

  const { data: actor, error: actorError } = await admin
    .from('app_users')
    .select('id, role, is_active')
    .eq('auth_user_id', authResult.user.id)
    .maybeSingle();
  if (actorError || !actor?.is_active || actor.role !== 'super_admin') {
    return jsonResponse({ error: 'Super Admin access is required.' }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Request body must be valid JSON.' }, 400);
  }

  if (body.action === 'reset_password') {
    const companyId = typeof body.companyId === 'string' ? body.companyId : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!companyId || password.length < 12) {
      return jsonResponse({ error: 'Company ID and a password of at least 12 characters are required.' }, 400);
    }

    const { data: target, error: targetError } = await admin
      .from('app_users')
      .select('auth_user_id')
      .eq('company_id', companyId)
      .eq('role', 'company_admin')
      .maybeSingle();
    if (targetError || !target?.auth_user_id) return jsonResponse({ error: 'Client account was not found.' }, 404);

    const { error: resetError } = await admin.auth.admin.updateUserById(target.auth_user_id, { password });
    if (resetError) return jsonResponse({ error: 'Password could not be reset.' }, 500);
    return jsonResponse({ ok: true });
  }

  if (body.action === 'delete_client') {
    const companyId = typeof body.companyId === 'string' ? body.companyId.trim() : '';
    if (!companyId) {
      return jsonResponse({ error: 'Company ID is required.' }, 400);
    }

    const { data: companyRow, error: companyLookupError } = await admin
      .from('companies')
      .select('id, name')
      .eq('id', companyId)
      .maybeSingle();
    if (companyLookupError || !companyRow) {
      return jsonResponse({ error: 'Client company was not found.' }, 404);
    }

    const { data: tenantUsers, error: usersError } = await admin
      .from('app_users')
      .select('id, auth_user_id, role')
      .eq('company_id', companyId);
    if (usersError) {
      return jsonResponse({ error: `Could not inspect client users: ${usersError.message}` }, 500);
    }

    if ((tenantUsers ?? []).some((u) => u.role === 'super_admin')) {
      return jsonResponse({ error: 'Cannot delete a company linked to a Super Admin account.' }, 403);
    }

    const authUserIds = (tenantUsers ?? [])
      .map((u) => u.auth_user_id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);

    const { error: deleteCompanyError } = await admin.from('companies').delete().eq('id', companyId);
    if (deleteCompanyError) {
      return jsonResponse({ error: `Client company could not be deleted: ${deleteCompanyError.message}` }, 500);
    }

    for (const uid of authUserIds) {
      await admin.auth.admin.deleteUser(uid);
    }

    return jsonResponse({ ok: true, deletedCompanyId: companyId, deletedCompanyName: companyRow.name });
  }

  const companyName = typeof body.companyName === 'string' ? body.companyName.trim() : '';
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const city = typeof body.city === 'string' ? body.city.trim() : '';
  const country = typeof body.country === 'string' ? body.country.trim() : '';
  const planName = body.planName === 'yearly' || body.planName === 'custom' ? body.planName : 'monthly';
  const planDays = typeof body.planDays === 'number' ? Math.min(Math.max(body.planDays, 1), 3650) : 30;
  const planAmount = typeof body.planAmount === 'number' ? Math.max(body.planAmount, 0) : 0;
  const maxUsers = typeof body.maxUsers === 'number' ? Math.max(Math.floor(body.maxUsers), 1) : 1;
  const allowAdditionalUsers = body.allowAdditionalUsers === true;

  if (!companyName || !fullName || !/^[a-z0-9._-]{3,32}$/.test(username) || password.length < 12) {
    return jsonResponse({
      error: 'Enter a company name, full name, a 3-32 character username, and a password of at least 12 characters.',
    }, 400);
  }

  const authEmail = authEmailForUsername(username);
  const { data: createdAuth, error: createAuthError } = await admin.auth.admin.createUser({
    email: authEmail,
    password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (createAuthError || !createdAuth.user) {
    return jsonResponse({ error: createAuthError?.message ?? 'Client account could not be created.' }, 400);
  }

  const authUserId = createdAuth.user.id;
  const companyId = crypto.randomUUID();
  const companyCode = `COMP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const startDate = new Date();
  const expiryDate = new Date(startDate);
  expiryDate.setDate(expiryDate.getDate() + planDays);

  const { error: companyError } = await admin.from('companies').insert({
    id: companyId,
    company_code: companyCode,
    name: companyName,
    email,
    phone,
    city,
    country,
    currency: 'PKR',
    status: 'active',
    allow_additional_users: allowAdditionalUsers,
    max_users: allowAdditionalUsers ? maxUsers : 1,
  });
  if (companyError) {
    await admin.auth.admin.deleteUser(authUserId);
    return jsonResponse({ error: `Client company could not be created: ${companyError.message}` }, 500);
  }

  const { error: profileError } = await admin.from('app_users').insert({
    auth_user_id: authUserId,
    company_id: companyId,
    username,
    full_name: fullName,
    email: authEmail,
    phone,
    password_hash: null,
    role: 'company_admin',
    permissions: {
      createReceipts: true,
      editReceipts: true,
      cancelRecords: true,
      stockAdjustments: true,
      paymentCollection: true,
      viewFinancials: true,
      exportReports: true,
      manageSettings: true,
      manageSecurity: true,
      manageBackup: true,
    },
    is_active: true,
  });
  if (profileError) {
    await admin.from('companies').delete().eq('id', companyId);
    await admin.auth.admin.deleteUser(authUserId);
    return jsonResponse({ error: `Client login could not be linked: ${profileError.message}` }, 500);
  }

  const { data: subscription, error: subscriptionError } = await admin
    .from('subscriptions')
    .insert({
      company_id: companyId,
      plan_name: planName,
      amount: planAmount,
      currency: 'PKR',
      status: 'active',
      is_enabled: true,
      start_date: startDate.toISOString().slice(0, 10),
      expiry_date: expiryDate.toISOString().slice(0, 10),
      notes: 'Created by Super Admin',
    })
    .select('*')
    .single();
  if (subscriptionError) {
    await admin.from('companies').delete().eq('id', companyId);
    await admin.auth.admin.deleteUser(authUserId);
    return jsonResponse({ error: `Client subscription could not be created: ${subscriptionError.message}` }, 500);
  }

  const { data: company, error: companyReadError } = await admin
    .from('companies')
    .select('*')
    .eq('id', companyId)
    .single();
  if (companyReadError || !company) {
    await admin.from('companies').delete().eq('id', companyId);
    await admin.auth.admin.deleteUser(authUserId);
    return jsonResponse({ error: 'Client account was created but could not be loaded.' }, 500);
  }

  return jsonResponse({ ok: true, company, subscription, username });
});

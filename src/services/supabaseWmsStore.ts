import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_CATEGORIES,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PREFIXES,
} from './defaults';
import { createEmptyDatabase } from './wmsStore';
import { getSupabaseClient } from './supabaseClient';
import type { Company, SaaSUser, Subscription, WMSDatabase } from '../types/wms';

const AUTH_EMAIL_DOMAIN = 'login.vaultwms.invalid';

interface AppUserRow {
  id: string;
  auth_user_id: string;
  company_id: string | null;
  username: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: SaaSUser['role'];
  permissions: SaaSUser['permissions'];
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

interface CompanyRow {
  id: string;
  company_code: string;
  name: string;
  logo_url: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  currency: string;
  date_format: Company['dateFormat'];
  default_language: Company['defaultLanguage'];
  status: Company['status'];
  allow_additional_users: boolean;
  max_users: number;
  receipt_prefixes: Company['receiptPrefixes'];
  dynamic_categories: Company['categories'] | null;
  notification_prefs: Company['notificationPrefs'] | null;
  created_at: string;
  updated_at: string;
}

interface SubscriptionRow {
  id: string;
  company_id: string;
  plan_name: Subscription['planName'];
  amount: number;
  currency: string;
  status: Subscription['status'];
  is_enabled: boolean;
  start_date: string;
  expiry_date: string;
  notes: string | null;
  created_at: string;
}

function mapUser(row: AppUserRow): SaaSUser {
  return {
    id: row.id,
    companyId: row.company_id,
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone ?? '',
    passwordHash: '',
    passwordSalt: '',
    role: row.role,
    permissions: row.permissions ?? DEFAULT_ADMIN_PERMISSIONS,
    isActive: row.is_active,
    ...(row.last_login_at ? { lastLoginAt: row.last_login_at } : {}),
    createdAt: row.created_at,
  };
}

function mapCompany(row: CompanyRow): Company {
  return {
    id: row.id,
    companyCode: row.company_code,
    name: row.name,
    ...(row.logo_url ? { logoDataUrl: row.logo_url } : {}),
    address: row.address ?? '',
    city: row.city ?? '',
    country: row.country ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    currency: row.currency,
    dateFormat: row.date_format,
    defaultLanguage: row.default_language,
    status: row.status,
    allowAdditionalUsers: row.allow_additional_users,
    maxUsers: row.max_users,
    receiptPrefixes: { ...DEFAULT_PREFIXES, ...(row.receipt_prefixes ?? {}) },
    categories: { ...DEFAULT_CATEGORIES, ...(row.dynamic_categories ?? {}) },
    notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS, ...(row.notification_prefs ?? {}) },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSubscription(row: SubscriptionRow): Subscription {
  return {
    id: row.id,
    companyId: row.company_id,
    planName: row.plan_name,
    amount: Number(row.amount),
    currency: row.currency,
    status: row.status,
    isEnabled: row.is_enabled,
    startDate: row.start_date,
    expiryDate: row.expiry_date,
    notes: row.notes ?? '',
    createdAt: row.created_at,
  };
}

export function authEmailForUsername(username: string): string {
  return `${username.trim().toLowerCase()}@${AUTH_EMAIL_DOMAIN}`;
}

function workspacePayload(database: WMSDatabase): Record<string, unknown> {
  const {
    schemaVersion: _schemaVersion,
    companies: _companies,
    subscriptions: _subscriptions,
    invitationLinks: _invitationLinks,
    users: _users,
    ...workspace
  } = database;
  return workspace;
}

function withWorkspace(database: WMSDatabase, payload: unknown): WMSDatabase {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return database;
  const candidate = payload as Partial<WMSDatabase>;
  return {
    ...database,
    ...candidate,
    schemaVersion: 1,
    companies: database.companies,
    subscriptions: database.subscriptions,
    invitationLinks: [],
    users: database.users,
  };
}

async function loadWorkspace(client: SupabaseClient, profile: SaaSUser): Promise<WMSDatabase> {
  const database = createEmptyDatabase();
  database.users = [profile];

  const companiesQuery = client.from('companies').select('*');
  const subscriptionsQuery = client.from('subscriptions').select('*');
  const [companiesResult, subscriptionsResult] = await Promise.all([
    profile.role === 'super_admin'
      ? companiesQuery
      : companiesQuery.eq('id', profile.companyId),
    profile.role === 'super_admin'
      ? subscriptionsQuery
      : subscriptionsQuery.eq('company_id', profile.companyId),
  ]);

  if (companiesResult.error) throw companiesResult.error;
  if (subscriptionsResult.error) throw subscriptionsResult.error;
  database.companies = (companiesResult.data ?? []).map((row) => mapCompany(row as CompanyRow));
  database.subscriptions = (subscriptionsResult.data ?? []).map((row) => mapSubscription(row as SubscriptionRow));

  if (profile.role !== 'super_admin' && profile.companyId) {
    const { data, error } = await client
      .from('company_workspace_state')
      .select('payload')
      .eq('company_id', profile.companyId)
      .maybeSingle();
    if (error) throw error;
    return withWorkspace(database, data?.payload);
  }

  return database;
}

export async function loadAuthenticatedWorkspace(): Promise<{
  database: WMSDatabase;
  user: SaaSUser;
} | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data: sessionResult, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  const authUser = sessionResult.session?.user;
  if (!authUser) return null;

  const { data, error } = await client
    .from('app_users')
    .select('*')
    .eq('auth_user_id', authUser.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    await client.auth.signOut();
    return null;
  }

  const user = mapUser(data as AppUserRow);
  if (!user.isActive) {
    await client.auth.signOut();
    return null;
  }

  return { database: await loadWorkspace(client, user), user };
}

export async function signInToSupabase(
  identifier: string,
  password: string
): Promise<{ database: WMSDatabase; user: SaaSUser }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');

  const normalizedIdentifier = identifier.trim();
  const email = normalizedIdentifier.includes('@')
    ? normalizedIdentifier.toLowerCase()
    : authEmailForUsername(normalizedIdentifier);
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;

  const loaded = await loadAuthenticatedWorkspace();
  if (!loaded) {
    await client.auth.signOut();
    throw new Error('This login is not linked to an active WMS user.');
  }
  return loaded;
}

export async function saveAuthenticatedWorkspace(
  database: WMSDatabase,
  user: SaaSUser
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || user.role === 'super_admin' || !user.companyId) return;

  const company = database.companies.find((candidate) => candidate.id === user.companyId);
  if (company) {
    const { error: companyError } = await client.from('companies').upsert(companyToRow(company));
    if (companyError) throw companyError;
  }

  const { error } = await client.from('company_workspace_state').upsert(
    {
      company_id: user.companyId,
      payload: workspacePayload(database),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'company_id' }
  );
  if (error) throw error;
}

function companyToRow(company: Company) {
  return {
    id: company.id,
    company_code: company.companyCode,
    name: company.name,
    logo_url: company.logoDataUrl ?? null,
    address: company.address,
    city: company.city,
    country: company.country,
    phone: company.phone,
    email: company.email,
    currency: company.currency,
    date_format: company.dateFormat,
    default_language: company.defaultLanguage,
    status: company.status,
    allow_additional_users: company.allowAdditionalUsers,
    max_users: company.maxUsers,
    receipt_prefixes: company.receiptPrefixes,
    dynamic_categories: company.categories,
    notification_prefs: company.notificationPrefs,
    updated_at: company.updatedAt,
  };
}

function subscriptionToRow(subscription: Subscription) {
  return {
    id: subscription.id,
    company_id: subscription.companyId,
    plan_name: subscription.planName,
    amount: subscription.amount,
    currency: subscription.currency,
    status: subscription.status,
    is_enabled: subscription.isEnabled,
    start_date: subscription.startDate,
    expiry_date: subscription.expiryDate,
    notes: subscription.notes,
  };
}

export async function saveSuperAdminWorkspace(database: WMSDatabase): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  if (database.companies.length > 0) {
    const { error } = await client.from('companies').upsert(database.companies.map(companyToRow));
    if (error) throw error;
  }
  if (database.subscriptions.length > 0) {
    const { error } = await client.from('subscriptions').upsert(database.subscriptions.map(subscriptionToRow));
    if (error) throw error;
  }
}

export async function signOutFromSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

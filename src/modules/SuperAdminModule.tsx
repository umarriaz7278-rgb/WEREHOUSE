import React, { useMemo, useState } from 'react';
import { Building2, Copy, KeyRound, Plus, RefreshCw, ShieldCheck, Ticket, Trash2 } from 'lucide-react';
import { Card, Modal, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { appendActivity, createInvitationLink, getCompanySubscriptionStatus, saveDatabase } from '../services/wmsStore';
import { getSupabaseClient, isCloudMode } from '../services/supabaseClient';
import {
  loadAuthenticatedWorkspace,
  logSuperAdminActivityInSupabase,
  updateCompanyStatusInSupabase,
  updateCompanyUserLimitInSupabase,
  updateSubscriptionInSupabase,
} from '../services/supabaseWmsStore';
import type { SubscriptionPlan } from '../types/wms';
import { hashPassword } from '../utils/crypto';
import { formatCurrency, formatDate, todayIsoDate } from '../utils/formatters';

export const SuperAdminModule: React.FC = () => {
  const { db, setDb, currentUser, t, notify, confirmAction } = useWms();
  const [tab, setTab] = useState<'companies' | 'subscriptions' | 'overview' | 'invitations'>('companies');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [companyNameHint, setCompanyNameHint] = useState('');
  const [clientUsername, setClientUsername] = useState('');
  const [clientFullName, setClientFullName] = useState('');
  const [clientPassword, setClientPassword] = useState('');
  const [provisioningBusy, setProvisioningBusy] = useState(false);
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [planName, setPlanName] = useState<SubscriptionPlan>('monthly');
  const [planDays, setPlanDays] = useState('30');
  const [planAmount, setPlanAmount] = useState('120');
  const [allowAdditionalUsers, setAllowAdditionalUsers] = useState(false);
  const [maxUsers, setMaxUsers] = useState('5');
  const [maxUses, setMaxUses] = useState('1');
  const [expiresInDays, setExpiresInDays] = useState('7');

  const [resetTargetCompanyId, setResetTargetCompanyId] = useState<string | null>(null);
  const [newAdminPass, setNewAdminPass] = useState('');

  const metrics = useMemo(() => {
    const today = todayIsoDate();
    const todayMs = new Date(today).getTime();
    const totalCompanies = db.companies.length;
    const activeCustomers = db.companies.filter((c) => c.status === 'active').length;
    const suspendedCustomers = db.companies.filter((c) => c.status !== 'active').length;

    const activeSubs = db.subscriptions.filter(
      (s) => s.isEnabled && s.status === 'active' && s.expiryDate >= today
    ).length;
    const expiredSubs = db.subscriptions.filter(
      (s) => s.expiryDate < today || s.status === 'expired'
    ).length;
    const revenue = db.subscriptions.reduce((sum, s) => sum + s.amount, 0);

    const expiringSoon = db.subscriptions.filter((s) => {
      const diff = (new Date(s.expiryDate).getTime() - todayMs) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= 14;
    });

    return { totalCompanies, activeCustomers, suspendedCustomers, activeSubs, expiredSubs, revenue, expiringSoon };
  }, [db.companies, db.subscriptions]);

  if (currentUser?.role !== 'super_admin') {
    return (
      <Card>
        <p className="text-xs text-rose-600">Access denied. Super Admin privileges required.</p>
      </Card>
    );
  }

  const extractFunctionError = async (error: unknown, fallback: string): Promise<string> => {
    if (error && typeof error === 'object' && 'context' in error) {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        try {
          const data = (await ctx.json()) as { error?: string };
          if (data?.error) return data.error;
        } catch {
          // ignore JSON parse failure
        }
      }
    }
    return error instanceof Error ? error.message : fallback;
  };

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCloudMode()) {
      const client = getSupabaseClient();
      const cleanUsername = clientUsername.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
        notify('error', 'Username must be 3–32 characters using only letters, numbers, dot (.), underscore (_), or hyphen (-) — no spaces.');
        return;
      }
      if (!client || clientPassword.length < 12) {
        notify('error', 'Use a password with at least 12 characters.');
        return;
      }

      setProvisioningBusy(true);
      try {
        const { error } = await client.functions.invoke('provision-client', {
          body: {
            companyName: companyNameHint,
            username: cleanUsername,
            fullName: clientFullName,
            password: clientPassword,
            email: customerEmail,
            phone: customerPhone,
            planName,
            planDays: Number(planDays) || 30,
            planAmount: Number(planAmount) || 0,
            allowAdditionalUsers,
            maxUsers: Number(maxUsers) || 1,
          },
        });
        if (error) {
          const message = await extractFunctionError(error, 'Client account could not be created.');
          throw new Error(message);
        }

        const refreshed = await loadAuthenticatedWorkspace();
        if (refreshed) setDb(refreshed.database);
        setInviteOpen(false);
        setCompanyNameHint('');
        setClientUsername('');
        setClientFullName('');
        setClientPassword('');
        setCustomerEmail('');
        setCustomerPhone('');
        setAllowAdditionalUsers(false);
        setMaxUsers('5');
        notify('success', `Client ${cleanUsername} created. Share the login details securely.`);
      } catch (error) {
        notify('error', error instanceof Error ? error.message : 'Client account could not be created.');
      } finally {
        setProvisioningBusy(false);
      }
      return;
    }

    const { db: next, invitation } = createInvitationLink(db, currentUser, {
      companyNameHint,
      customerEmail,
      customerPhone,
      planName,
      planDays: Number(planDays) || 30,
      planAmount: Number(planAmount) || 0,
      allowAdditionalUsers,
      maxUsers: Number(maxUsers) || 1,
      maxUses: Number(maxUses) || 1,
      expiresInDays: Number(expiresInDays) || 7,
    });
    setDb(next);
    setInviteOpen(false);
    const link = `${window.location.origin}/?invite=${invitation.token}`;
    navigator.clipboard?.writeText(link).catch(() => {});
    notify('success', 'Invitation link generated & copied to clipboard.');
  };

  const handleRefresh = async () => {
    if (!isCloudMode()) return;
    setRefreshing(true);
    try {
      const refreshed = await loadAuthenticatedWorkspace();
      if (refreshed) setDb(refreshed.database);
      notify('success', 'Client list refreshed.');
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'Failed to refresh clients.');
    } finally {
      setRefreshing(false);
    }
  };

  const deleteClientCompany = async (companyId: string, companyName: string) => {
    if (isCloudMode()) {
      const client = getSupabaseClient();
      if (!client) {
        notify('error', 'Supabase client is not configured.');
        return;
      }
      setBusyActionId(companyId);
      try {
        const { error } = await client.functions.invoke('provision-client', {
          body: { action: 'delete_client', companyId },
        });
        if (error) {
          const message = await extractFunctionError(error, 'Client company could not be deleted.');
          throw new Error(message);
        }
        await logSuperAdminActivityInSupabase(
          currentUser,
          'DELETE_COMPANY',
          `Deleted client company ${companyName} (${companyId})`,
          null
        );
        const refreshed = await loadAuthenticatedWorkspace();
        if (refreshed) setDb(refreshed.database);
        notify('success', `Client "${companyName}" deleted permanently.`);
      } catch (error) {
        notify('error', error instanceof Error ? error.message : 'Client company could not be deleted.');
      } finally {
        setBusyActionId(null);
      }
      return;
    }

    let next = {
      ...db,
      companies: db.companies.filter((c) => c.id !== companyId),
      subscriptions: db.subscriptions.filter((s) => s.companyId !== companyId),
      users: db.users.filter((u) => u.companyId !== companyId),
      warehouses: db.warehouses.filter((x) => x.companyId !== companyId),
      warehouseLocations: db.warehouseLocations.filter((x) => x.companyId !== companyId),
      parties: db.parties.filter((x) => x.companyId !== companyId),
      suppliers: db.suppliers.filter((x) => x.companyId !== companyId),
      itemsMaster: db.itemsMaster.filter((x) => x.companyId !== companyId),
      cashBankAccounts: db.cashBankAccounts.filter((x) => x.companyId !== companyId),
      storageRateRules: db.storageRateRules.filter((x) => x.companyId !== companyId),
      inwardReceipts: db.inwardReceipts.filter((x) => x.companyId !== companyId),
      inwardItems: db.inwardItems.filter((x) => x.companyId !== companyId),
      inwardExpenses: db.inwardExpenses.filter((x) => x.companyId !== companyId),
      stockLots: db.stockLots.filter((x) => x.companyId !== companyId),
      dispatchReceipts: db.dispatchReceipts.filter((x) => x.companyId !== companyId),
      dispatchItems: db.dispatchItems.filter((x) => x.companyId !== companyId),
      dispatchExpenses: db.dispatchExpenses.filter((x) => x.companyId !== companyId),
      stockTransfers: db.stockTransfers.filter((x) => x.companyId !== companyId),
      stockAdjustments: db.stockAdjustments.filter((x) => x.companyId !== companyId),
      partyLedgerEntries: db.partyLedgerEntries.filter((x) => x.companyId !== companyId),
      paymentReceipts: db.paymentReceipts.filter((x) => x.companyId !== companyId),
      storageBillingRecords: db.storageBillingRecords.filter((x) => x.companyId !== companyId),
      incomeExpenseEntries: db.incomeExpenseEntries.filter((x) => x.companyId !== companyId),
      pageSecurityRules: db.pageSecurityRules.filter((x) => x.companyId !== companyId),
    };
    next = appendActivity(
      next,
      currentUser,
      'Super Admin',
      'DELETE_COMPANY',
      `Deleted client company ${companyName} (${companyId})`,
      null
    );
    saveDatabase(next);
    setDb(next);
    notify('success', `Client "${companyName}" deleted permanently.`);
  };

  const toggleCompanyStatus = async (companyId: string, status: 'active' | 'inactive' | 'suspended') => {
    if (isCloudMode()) {
      setBusyActionId(companyId);
      try {
        await updateCompanyStatusInSupabase(companyId, status);
        await logSuperAdminActivityInSupabase(
          currentUser,
          'COMPANY_STATUS',
          `Changed company ${companyId} status to ${status}`,
          companyId
        );
        const refreshed = await loadAuthenticatedWorkspace();
        if (refreshed) setDb(refreshed.database);
        notify('success', `Company status updated to ${status}.`);
      } catch (error) {
        notify('error', error instanceof Error ? error.message : 'Failed to update company status.');
      } finally {
        setBusyActionId(null);
      }
      return;
    }

    let next = {
      ...db,
      companies: db.companies.map((c) => (c.id === companyId ? { ...c, status } : c)),
    };
    next = appendActivity(next, currentUser, 'Super Admin', 'COMPANY_STATUS', `Changed company ${companyId} status to ${status}`, null);
    saveDatabase(next);
    setDb(next);
    notify('success', `Company status updated to ${status}.`);
  };

  const toggleAllowAdditionalUsers = async (companyId: string, currentVal: boolean) => {
    const nextAllow = !currentVal;
    const targetCompany = db.companies.find((c) => c.id === companyId);
    const nextMax = nextAllow ? Math.max(5, targetCompany?.maxUsers ?? 5) : 1;

    if (isCloudMode()) {
      setBusyActionId(companyId);
      try {
        await updateCompanyUserLimitInSupabase(companyId, nextAllow, nextMax);
        await logSuperAdminActivityInSupabase(
          currentUser,
          'USER_LIMIT_POLICY',
          `Set allowAdditionalUsers=${nextAllow} (max ${nextMax}) for company ${companyId}`,
          companyId
        );
        const refreshed = await loadAuthenticatedWorkspace();
        if (refreshed) setDb(refreshed.database);
        notify('success', 'Customer user-creation permission updated.');
      } catch (error) {
        notify('error', error instanceof Error ? error.message : 'Failed to update user limit.');
      } finally {
        setBusyActionId(null);
      }
      return;
    }

    let next = {
      ...db,
      companies: db.companies.map((c) =>
        c.id === companyId ? { ...c, allowAdditionalUsers: nextAllow, maxUsers: nextMax } : c
      ),
    };
    next = appendActivity(
      next,
      currentUser,
      'Super Admin',
      'USER_LIMIT_POLICY',
      `Set allowAdditionalUsers=${nextAllow} for company ${companyId}`,
      null
    );
    saveDatabase(next);
    setDb(next);
    notify('success', 'Customer user-creation permission updated.');
  };

  const extendSubscription = async (subId: string, days: number) => {
    const sub = db.subscriptions.find((s) => s.id === subId);
    if (!sub) return;
    const base = new Date(sub.expiryDate) > new Date() ? new Date(sub.expiryDate) : new Date();
    base.setDate(base.getDate() + days);
    const nextDate = base.toISOString().slice(0, 10);

    if (isCloudMode()) {
      setBusyActionId(subId);
      try {
        await updateSubscriptionInSupabase(subId, {
          expiryDate: nextDate,
          status: 'active',
          isEnabled: true,
        });
        await logSuperAdminActivityInSupabase(
          currentUser,
          'EXTEND_SUBSCRIPTION',
          `Extended subscription ${subId} by ${days} days to ${nextDate}`,
          sub.companyId
        );
        const refreshed = await loadAuthenticatedWorkspace();
        if (refreshed) setDb(refreshed.database);
        notify('success', `Subscription extended to ${nextDate}.`);
      } catch (error) {
        notify('error', error instanceof Error ? error.message : 'Failed to extend subscription.');
      } finally {
        setBusyActionId(null);
      }
      return;
    }

    let next = {
      ...db,
      subscriptions: db.subscriptions.map((s) =>
        s.id === subId ? { ...s, expiryDate: nextDate, status: 'active' as const, isEnabled: true } : s
      ),
    };
    next = appendActivity(next, currentUser, 'Super Admin', 'EXTEND_SUBSCRIPTION', `Extended subscription ${subId} by ${days} days to ${nextDate}`, null);
    saveDatabase(next);
    setDb(next);
    notify('success', `Subscription extended to ${nextDate}.`);
  };

  const toggleSubscriptionEnabled = async (subId: string, currentEnabled: boolean) => {
    const nextEnabled = !currentEnabled;
    const nextStatus = nextEnabled ? ('active' as const) : ('suspended' as const);
    const sub = db.subscriptions.find((s) => s.id === subId);

    if (isCloudMode()) {
      setBusyActionId(subId);
      try {
        await updateSubscriptionInSupabase(subId, {
          isEnabled: nextEnabled,
          status: nextStatus,
        });
        await logSuperAdminActivityInSupabase(
          currentUser,
          'TOGGLE_SUBSCRIPTION',
          `Set subscription ${subId} enabled=${nextEnabled}`,
          sub?.companyId ?? null
        );
        const refreshed = await loadAuthenticatedWorkspace();
        if (refreshed) setDb(refreshed.database);
        notify('success', nextEnabled ? 'Subscription turned ON.' : 'Subscription turned OFF.');
      } catch (error) {
        notify('error', error instanceof Error ? error.message : 'Failed to update subscription.');
      } finally {
        setBusyActionId(null);
      }
      return;
    }

    let next = {
      ...db,
      subscriptions: db.subscriptions.map((s) =>
        s.id === subId
          ? { ...s, isEnabled: nextEnabled, status: nextStatus }
          : s
      ),
    };
    next = appendActivity(next, currentUser, 'Super Admin', 'TOGGLE_SUBSCRIPTION', `Set subscription ${subId} enabled=${nextEnabled}`, null);
    saveDatabase(next);
    setDb(next);
    notify('success', nextEnabled ? 'Subscription turned ON.' : 'Subscription turned OFF.');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTargetCompanyId) return;
    if (isCloudMode()) {
      const client = getSupabaseClient();
      if (!client) return;
      try {
        const { error } = await client.functions.invoke('provision-client', {
          body: {
            action: 'reset_password',
            companyId: resetTargetCompanyId,
            password: newAdminPass,
          },
        });
        if (error) throw error;
        setResetTargetCompanyId(null);
        setNewAdminPass('');
        notify('success', 'Client password was reset.');
      } catch (error) {
        notify('error', error instanceof Error ? error.message : 'Password could not be reset.');
      }
      return;
    }

    const { hash, salt } = await hashPassword(newAdminPass);
    let next = {
      ...db,
      users: db.users.map((u) =>
        u.companyId === resetTargetCompanyId && u.role === 'company_admin'
          ? { ...u, passwordHash: hash, passwordSalt: salt }
          : u
      ),
    };
    next = appendActivity(next, currentUser, 'Super Admin', 'RESET_PASSWORD', `Reset admin password for company ${resetTargetCompanyId}`, null);
    saveDatabase(next);
    setDb(next);
    setResetTargetCompanyId(null);
    setNewAdminPass('');
    notify('success', 'Customer admin password reset securely.');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('saas', 'title')}
        subtitle={t('saas', 'subtitle')}
        actions={
          <div className="flex items-center gap-2">
            {isCloudMode() && (
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void handleRefresh()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
              </button>
            )}
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f]"
            >
              <Ticket className="h-3.5 w-3.5" /> {isCloudMode() ? 'Add Client' : t('saas', 'generateInvite')}
            </button>
          </div>
        }
      />

      {/* SaaS Metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {[
          { label: t('saas', 'totalCompanies'), val: metrics.totalCompanies },
          { label: t('saas', 'activeCustomers'), val: metrics.activeCustomers },
          { label: t('saas', 'suspendedCustomers'), val: metrics.suspendedCustomers },
          { label: t('saas', 'activeSubscriptions'), val: metrics.activeSubs },
          { label: t('saas', 'expiredSubscriptions'), val: metrics.expiredSubs },
          { label: t('saas', 'subscriptionRevenue'), val: formatCurrency(metrics.revenue, isCloudMode() ? 'PKR' : 'USD') },
        ].map((m, i) => (
          <div key={i} className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="text-[11px] text-slate-500">{m.label}</div>
            <div className="mt-1.5 text-lg font-bold tabular-nums text-slate-900">{m.val}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {(['companies', 'subscriptions', 'overview', 'invitations'] as const)
          .filter((k) => !isCloudMode() || k !== 'invitations')
          .map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === k ? 'bg-[#0f1e36] text-white' : 'border border-slate-200 bg-white text-slate-600'
            }`}
          >
            {t('saas', k === 'overview' ? 'tabOverview' : k === 'companies' ? 'tabCompanies' : k === 'invitations' ? 'tabInvitations' : 'tabSubscriptions')}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card title="Subscription Expiry Notifications (Next 14 Days)">
            {metrics.expiringSoon.length === 0 ? (
              <p className="text-xs text-slate-400">No subscriptions expiring within the next 14 days.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {metrics.expiringSoon.map((s) => (
                  <li key={s.id} className="flex items-center justify-between rounded bg-amber-50 px-3 py-2 text-amber-900">
                    <span>{db.companies.find((c) => c.id === s.companyId)?.name}</span>
                    <span className="font-semibold">Expires {s.expiryDate}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Recent SaaS Platform Activity">
            <ul className="space-y-2 text-xs">
              {db.activityLogs.slice(0, 6).map((a) => (
                <li key={a.id} className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <div>
                    <span className="font-medium text-slate-800">{a.username}</span> — {a.details}
                  </div>
                  <span className="text-[10px] text-slate-400">{formatDate(a.createdAt, 'YYYY-MM-DD', true)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === 'companies' && (
        <Card title="Customer Account Management">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2 text-start font-medium">Code</th>
                  <th className="px-3 py-2 text-start font-medium">Company</th>
                  <th className="px-3 py-2 text-start font-medium">Contact</th>
                  <th className="px-3 py-2 text-center font-medium">Subscription</th>
                  <th className="px-3 py-2 text-center font-medium">{t('saas', 'allowUsers')}</th>
                  <th className="px-3 py-2 text-center font-medium">{t('app', 'status')}</th>
                  <th className="px-3 py-2 text-end font-medium">{t('app', 'actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.companies.map((c) => {
                  const sub = getCompanySubscriptionStatus(db, c.id).subscription;
                  return (
                    <tr key={c.id}>
                      <td className="px-3 py-2 font-mono font-semibold">{c.companyCode}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" /> {c.name}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{c.phone} • {c.email}</td>
                      <td className="px-3 py-2 text-center">
                        <StatusBadge status={sub?.status ?? 'inactive'} />
                        <div className="text-[10px] text-slate-400">{sub?.expiryDate}</div>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          disabled={busyActionId === c.id}
                          onClick={() => void toggleAllowAdditionalUsers(c.id, c.allowAdditionalUsers)}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium disabled:opacity-50 ${
                            c.allowAdditionalUsers ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {c.allowAdditionalUsers ? `Enabled (${c.maxUsers})` : 'Locked (1)'}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-center"><StatusBadge status={c.status} /></td>
                      <td className="px-3 py-2 text-end">
                        <div className="inline-flex gap-1">
                          {c.status === 'active' ? (
                            <button
                              type="button"
                              disabled={busyActionId === c.id}
                              onClick={() =>
                                confirmAction({
                                  title: 'Suspend Customer',
                                  danger: true,
                                  message: `Suspend ${c.name}? Users from this company will not be able to sign in.`,
                                  onConfirm: () => toggleCompanyStatus(c.id, 'suspended'),
                                })
                              }
                              className="rounded border border-rose-200 px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              {t('saas', 'suspend')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyActionId === c.id}
                              onClick={() => void toggleCompanyStatus(c.id, 'active')}
                              className="rounded border border-emerald-200 px-2 py-1 text-[11px] text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                            >
                              {t('saas', 'activate')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setResetTargetCompanyId(c.id);
                              setNewAdminPass('');
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                          >
                            <KeyRound className="h-3 w-3" /> Reset PW
                          </button>
                          <button
                            type="button"
                            disabled={busyActionId === c.id}
                            onClick={() =>
                              confirmAction({
                                title: 'Delete Client Company',
                                danger: true,
                                message: `Permanently delete "${c.name}" (${c.companyCode}) and ALL its warehouses, parties, stock, receipts, ledgers, subscriptions, and login users? This action cannot be undone.`,
                                onConfirm: () => deleteClientCompany(c.id, c.name),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            title="Delete client permanently"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'invitations' && !isCloudMode() && (
        <Card title="Customer Onboarding Invitation Links">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2 text-start font-medium">Token</th>
                  <th className="px-3 py-2 text-start font-medium">Customer Hint</th>
                  <th className="px-3 py-2 text-start font-medium">Plan</th>
                  <th className="px-3 py-2 text-center font-medium">Uses</th>
                  <th className="px-3 py-2 text-start font-medium">Expires</th>
                  <th className="px-3 py-2 text-center font-medium">Status</th>
                  <th className="px-3 py-2 text-end font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.invitationLinks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-slate-400">No invitation links generated yet.</td>
                  </tr>
                ) : (
                  db.invitationLinks.map((inv) => {
                    const link = `${window.location.origin}/?invite=${inv.token}`;
                    return (
                      <tr key={inv.id}>
                        <td className="px-3 py-2 font-mono text-[11px]">{inv.token.slice(0, 12)}...</td>
                        <td className="px-3 py-2 font-medium">{inv.companyNameHint || inv.customerEmail || 'General Invite'}</td>
                        <td className="px-3 py-2 uppercase">{inv.planName} ({inv.planDays}d)</td>
                        <td className="px-3 py-2 text-center tabular-nums">{inv.usedCount} / {inv.maxUses}</td>
                        <td className="px-3 py-2 text-slate-600">{formatDate(inv.expiresAt)}</td>
                        <td className="px-3 py-2 text-center">
                          <StatusBadge status={inv.isActive ? 'active' : 'cancelled'} />
                        </td>
                        <td className="px-3 py-2 text-end">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(link);
                                notify('success', 'Invitation link copied!');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                            >
                              <Copy className="h-3 w-3" /> Copy Link
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = {
                                  ...db,
                                  invitationLinks: db.invitationLinks.map((x) =>
                                    x.id === inv.id ? { ...x, isActive: !x.isActive } : x
                                  ),
                                };
                                saveDatabase(next);
                                setDb(next);
                              }}
                              className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                            >
                              {inv.isActive ? t('saas', 'revoke') : t('saas', 'activate')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'subscriptions' && (
        <Card title="Subscription Management">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2 text-start font-medium">Company</th>
                  <th className="px-3 py-2 text-start font-medium">Plan</th>
                  <th className="px-3 py-2 text-start font-medium">Start</th>
                  <th className="px-3 py-2 text-start font-medium">Expiry</th>
                  <th className="px-3 py-2 text-end font-medium">Amount</th>
                  <th className="px-3 py-2 text-center font-medium">Status</th>
                  <th className="px-3 py-2 text-end font-medium">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.subscriptions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2 font-semibold">{db.companies.find((c) => c.id === s.companyId)?.name}</td>
                    <td className="px-3 py-2 uppercase">{s.planName}</td>
                    <td className="px-3 py-2">{s.startDate}</td>
                    <td className="px-3 py-2 font-semibold">{s.expiryDate}</td>
                    <td className="px-3 py-2 text-end tabular-nums">{formatCurrency(s.amount, s.currency)}</td>
                    <td className="px-3 py-2 text-center"><StatusBadge status={s.isEnabled ? s.status : 'suspended'} /></td>
                    <td className="px-3 py-2 text-end">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          disabled={busyActionId === s.id}
                          onClick={() => void extendSubscription(s.id, 30)}
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] hover:bg-slate-50 disabled:opacity-50"
                        >
                          {t('saas', 'extend30')}
                        </button>
                        <button
                          type="button"
                          disabled={busyActionId === s.id}
                          onClick={() => void extendSubscription(s.id, 365)}
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] hover:bg-slate-50 disabled:opacity-50"
                        >
                          {t('saas', 'extend365')}
                        </button>
                        <button
                          type="button"
                          disabled={busyActionId === s.id}
                          onClick={() => void toggleSubscriptionEnabled(s.id, s.isEnabled)}
                          className={`rounded border px-2 py-1 text-[11px] font-medium disabled:opacity-50 ${
                            s.isEnabled ? 'border-rose-200 text-rose-700 hover:bg-rose-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {s.isEnabled ? 'Turn OFF' : 'Turn ON'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title={isCloudMode() ? 'Create Client Account' : t('saas', 'generateInvite')} size="md">
        <form onSubmit={handleGenerateInvite} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Company Name</label>
            <input type="text" required placeholder="e.g. Crescent Cargo Logistics" value={companyNameHint} onChange={(e) => setCompanyNameHint(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          {isCloudMode() && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Client Username</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  pattern="[A-Za-z0-9._-]+"
                  placeholder="e.g. safeer_shaheen"
                  title="Use 3-32 letters, numbers, dot, underscore, or hyphen (no spaces)."
                  value={clientUsername}
                  onChange={(e) => setClientUsername(e.target.value.replace(/\s+/g, ''))}
                  className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs"
                />
                <p className="mt-1 text-[10px] text-slate-500">No spaces (letters, numbers, ., _, -)</p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Client Admin Name</label>
                <input type="text" required value={clientFullName} onChange={(e) => setClientFullName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Initial Password (12+ characters)</label>
                <input type="password" required minLength={12} autoComplete="new-password" value={clientPassword} onChange={(e) => setClientPassword(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Customer Email</label>
              <input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">WhatsApp / Phone</label>
              <input type="text" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Plan</label>
              <select
                value={planName}
                onChange={(e) => {
                  const val = e.target.value as SubscriptionPlan;
                  setPlanName(val);
                  if (val === 'monthly') setPlanDays('30');
                  if (val === 'yearly') setPlanDays('365');
                }}
                className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs"
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Plan Days</label>
              <input type="number" min="1" value={planDays} onChange={(e) => setPlanDays(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Amount ({isCloudMode() ? 'PKR' : 'USD'})</label>
              <input type="number" min="0" value={planAmount} onChange={(e) => setPlanAmount(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
          </div>
          {!isCloudMode() && <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Link Expiry (Days)</label>
              <input type="number" min="1" value={expiresInDays} onChange={(e) => setExpiresInDays(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Max Uses</label>
              <input type="number" min="1" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
          </div>}
          <div className="flex items-center justify-between rounded bg-slate-50 px-3 py-2 text-xs">
            <label className="flex items-center gap-2 font-medium text-slate-700">
              <input type="checkbox" checked={allowAdditionalUsers} onChange={(e) => setAllowAdditionalUsers(e.target.checked)} />
              Allow Customer to Create Additional Users
            </label>
            {allowAdditionalUsers && (
              <input type="number" min="2" value={maxUsers} onChange={(e) => setMaxUsers(e.target.value)} className="h-7 w-20 rounded border border-slate-300 px-2 text-xs" />
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setInviteOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" disabled={provisioningBusy} className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white disabled:opacity-60">
              <Plus className="h-3.5 w-3.5" /> {isCloudMode() ? (provisioningBusy ? 'Creating...' : 'Create Client') : 'Generate & Copy Link'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(resetTargetCompanyId)} onClose={() => setResetTargetCompanyId(null)} title={t('saas', 'resetPassword')} size="md">
        <form onSubmit={handleResetPassword} className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Enter a new temporary password for the company administrator.
          </div>
          <input
            type="password"
            required
            minLength={isCloudMode() ? 12 : 6}
            placeholder={isCloudMode() ? 'New password (min 12 chars)' : 'New password (min 6 chars)'}
            value={newAdminPass}
            onChange={(e) => setNewAdminPass(e.target.value)}
            className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResetTargetCompanyId(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">{t('app', 'update')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

import React, { useState } from 'react';
import {
  Database,
  Download,
  Lock,
  Plus,
  Shield,
  Trash2,
  Unlock,
  Upload,
  Users,
} from 'lucide-react';
import { Card, Modal, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import {
  appendActivity,
  createTenantUser,
  exportCompanyBackup,
  getCompanySubscriptionStatus,
  removePageSecurityPassword,
  saveDatabase,
  setPageSecurityPassword,
  validateAndRestoreCompanyBackup,
} from '../services/wmsStore';
import type { Company, ModuleKey, UserRole } from '../types/wms';
import { ActivityLogModule } from './BarcodesAndActivityModule';

type SettingsTab =
  | 'profile'
  | 'preferences'
  | 'dynamic'
  | 'users'
  | 'page_security'
  | 'backup'
  | 'activity'
  | 'subscription';

const PROTECTABLE_MODULES: ModuleKey[] = [
  'dashboard',
  'inward',
  'dispatch',
  'warehouses',
  'parties',
  'ledger',
  'reports',
  'settings',
];

export const SettingsModule: React.FC = () => {
  const {
    db,
    setDb,
    activeCompany,
    currentUser,
    language,
    setLanguage,
    t,
    notify,
    confirmAction,
    hasPermission,
  } = useWms();

  const [tab, setTab] = useState<SettingsTab>('profile');

  // Profile state
  const [name, setName] = useState(activeCompany?.name ?? '');
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(activeCompany?.logoDataUrl);
  const [address, setAddress] = useState(activeCompany?.address ?? '');
  const [city, setCity] = useState(activeCompany?.city ?? '');
  const [country, setCountry] = useState(activeCompany?.country ?? '');
  const [phone, setPhone] = useState(activeCompany?.phone ?? '');
  const [email, setEmail] = useState(activeCompany?.email ?? '');
  const [currency, setCurrency] = useState(activeCompany?.currency ?? 'PKR');
  const [dateFormat, setDateFormat] = useState<Company['dateFormat']>(activeCompany?.dateFormat ?? 'YYYY-MM-DD');

  // Dynamic category adder
  const [catGroup, setCatGroup] = useState<keyof Company['categories']>('units');
  const [newCatVal, setNewCatVal] = useState('');

  // User creation modal
  const [userModal, setUserModal] = useState(false);
  const [uUsername, setUUsername] = useState('');
  const [uFullName, setUFullName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<Exclude<UserRole, 'super_admin'>>('warehouse_manager');

  // Page security modal
  const [lockModalModule, setLockModalModule] = useState<ModuleKey | null>(null);
  const [pagePass, setPagePass] = useState('');

  // Backup restore progress
  const [restoreProgress, setRestoreProgress] = useState<string>('');

  if (!activeCompany || !currentUser) return null;
  const cid = activeCompany.id;

  const saveCompanyProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPermission('manageSettings')) {
      notify('error', 'Insufficient permission to edit company settings.');
      return;
    }
    let next = {
      ...db,
      companies: db.companies.map((c) =>
        c.id === cid
          ? {
              ...c,
              name: name.trim(),
              logoDataUrl,
              address: address.trim(),
              city: city.trim(),
              country: country.trim(),
              phone: phone.trim(),
              email: email.trim(),
              currency: currency.trim().toUpperCase(),
              dateFormat,
              updatedAt: new Date().toISOString(),
            }
          : c
      ),
    };
    next = appendActivity(next, currentUser, 'Settings', 'UPDATE_PROFILE', `Updated company profile for ${name}`);
    saveDatabase(next);
    setDb(next);
    notify('success', t('app', 'successUpdated'));
  };

  const handleAddDynamicItem = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newCatVal.trim();
    if (!val || catGroup === 'paymentMethods') return;
    const currentList = activeCompany.categories[catGroup] as string[];
    if (currentList.includes(val)) {
      notify('error', 'Category value already exists.');
      return;
    }
    const next = {
      ...db,
      companies: db.companies.map((c) =>
        c.id === cid
          ? { ...c, categories: { ...c.categories, [catGroup]: [...currentList, val] } }
          : c
      ),
    };
    saveDatabase(next);
    setDb(next);
    setNewCatVal('');
    notify('success', 'Dynamic category updated.');
  };

  const handleRemoveDynamicItem = (group: keyof Company['categories'], item: string) => {
    if (group === 'paymentMethods') return;
    const currentList = activeCompany.categories[group] as string[];
    if (currentList.length <= 1) return;
    const next = {
      ...db,
      companies: db.companies.map((c) =>
        c.id === cid
          ? { ...c, categories: { ...c.categories, [group]: currentList.filter((x) => x !== item) } }
          : c
      ),
    };
    saveDatabase(next);
    setDb(next);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const next = await createTenantUser(db, currentUser, activeCompany, {
        username: uUsername,
        fullName: uFullName,
        email: uEmail,
        phone: uPhone,
        password: uPassword,
        role: uRole,
      });
      setDb(next);
      setUserModal(false);
      setUUsername('');
      setUFullName('');
      setUEmail('');
      setUPhone('');
      setUPassword('');
      notify('success', 'User created successfully.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create user');
    }
  };

  const handleSetPageLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockModalModule) return;
    try {
      const next = await setPageSecurityPassword(db, currentUser, cid, lockModalModule, pagePass);
      setDb(next);
      setLockModalModule(null);
      setPagePass('');
      notify('success', `Password lock enabled on ${t('nav', lockModalModule)}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to lock page');
    }
  };

  const handleDownloadBackup = async () => {
    if (!hasPermission('manageBackup')) {
      notify('error', 'Insufficient permission to export backups.');
      return;
    }
    const { payload, db: next } = await exportCompanyBackup(db, currentUser, cid);
    setDb(next);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VaultWMS-Backup-${activeCompany.companyCode}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Complete company backup exported.');
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!hasPermission('manageBackup')) {
      notify('error', 'Insufficient permission to restore backups.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawJson = String(reader.result ?? '');
      confirmAction({
        title: 'Confirm Data Restore & Replacement',
        danger: true,
        message: `Restoring "${file.name}" will replace existing records for ${activeCompany.name}. Other companies are completely isolated and unaffected. Proceed?`,
        onConfirm: async () => {
          try {
            setRestoreProgress('Validating integrity checksum & tenant isolation...');
            const next = await validateAndRestoreCompanyBackup(db, currentUser, cid, rawJson);
            setDb(next);
            setRestoreProgress('Restore completed successfully.');
            notify('success', 'Company data restored successfully.');
          } catch (err) {
            setRestoreProgress('');
            notify('error', err instanceof Error ? err.message : 'Restore failed');
          }
        },
      });
    };
    reader.readAsText(file);
  };

  const subInfo = getCompanySubscriptionStatus(db, cid);
  const companyUsers = db.users.filter((u) => u.companyId === cid);

  const tabs: { key: SettingsTab; label: string }[] = [
    { key: 'profile', label: t('settings', 'tabProfile') },
    { key: 'preferences', label: t('settings', 'tabPreferences') },
    { key: 'dynamic', label: t('settings', 'tabDynamicLists') },
    { key: 'users', label: t('settings', 'tabUsers') },
    { key: 'page_security', label: t('settings', 'tabPageSecurity') },
    { key: 'backup', label: t('settings', 'tabBackup') },
    { key: 'activity', label: t('nav', 'activity_log') },
    { key: 'subscription', label: t('settings', 'tabSubscription') },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={t('settings', 'title')} subtitle={t('settings', 'subtitle')} />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            type="button"
            onClick={() => setTab(tb.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === tb.key ? 'bg-[#0f1e36] text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card title={t('settings', 'tabProfile')}>
          <form onSubmit={saveCompanyProfile} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Company Logo Upload for PDF & Print Letterheads */}
            <div className="flex flex-col gap-3 rounded-lg border border-indigo-200/80 bg-indigo-50/40 p-3.5 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt="Company Logo"
                    className="h-14 w-14 rounded-lg border border-slate-200 bg-white object-contain p-1 shadow-xs"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-gradient-to-br from-[#0f1e36] to-indigo-700 text-lg font-bold text-white shadow-xs">
                    {(name || 'VW')
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0]?.toUpperCase() ?? '')
                      .join('') || 'VW'}
                  </div>
                )}
                <div>
                  <div className="text-xs font-semibold text-slate-900">Company Logo (For PDF & Print Receipts)</div>
                  <p className="text-[11px] text-slate-500">
                    Appears automatically at the top heading of every Inward, Dispatch, Payment, and Report PDF.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer rounded-md border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50">
                  Upload Logo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (file.size > 1.5 * 1024 * 1024) {
                        notify('error', 'Logo image must be smaller than 1.5 MB.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => setLogoDataUrl(String(reader.result));
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoDataUrl(undefined)}
                    className="rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyName')}</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Company Code</label>
              <input type="text" disabled value={activeCompany.companyCode} className="h-9 w-full rounded-md border border-slate-200 bg-slate-100 px-3 font-mono text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyPhone')}</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyEmail')}</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyCity')}</label>
              <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('auth', 'companyCountry')}</label>
              <input type="text" value={country} onChange={(e) => setCountry(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('parties', 'address')}</label>
              <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Currency</label>
              <input type="text" required value={currency} onChange={(e) => setCurrency(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs uppercase" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Date Format</label>
              <select value={dateFormat} onChange={(e) => setDateFormat(e.target.value as Company['dateFormat'])} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              </select>
            </div>
            <div className="flex justify-end pt-2 sm:col-span-2">
              <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white hover:bg-[#172d4f]">
                {t('app', 'save')}
              </button>
            </div>
          </form>
        </Card>
      )}

      {tab === 'preferences' && (
        <Card title={t('settings', 'tabPreferences')}>
          <div className="space-y-4 text-xs">
            <div>
              <div className="mb-2 font-medium text-slate-700">Interface Language & Direction (Does not affect stored data)</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`rounded-md px-4 py-2 font-medium ${language === 'en' ? 'bg-[#0f1e36] text-white' : 'border border-slate-300 bg-white text-slate-700'}`}
                >
                  English (LTR)
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('ur')}
                  className={`rounded-md px-4 py-2 font-medium ${language === 'ur' ? 'bg-[#0f1e36] text-white' : 'border border-slate-300 bg-white text-slate-700'}`}
                >
                  اردو (RTL)
                </button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {tab === 'dynamic' && (
        <Card title={t('settings', 'tabDynamicLists')}>
          <form onSubmit={handleAddDynamicItem} className="mb-4 flex flex-wrap gap-2">
            <select value={catGroup} onChange={(e) => setCatGroup(e.target.value as keyof Company['categories'])} className="h-9 rounded-md border border-slate-300 px-3 text-xs">
              <option value="units">Units of Measurement</option>
              <option value="itemCategories">Item Categories</option>
              <option value="inwardExpenseCategories">Inward Expense Categories</option>
              <option value="outwardExpenseCategories">Outward Expense Categories</option>
              <option value="incomeCategories">Income Categories</option>
              <option value="businessExpenseCategories">Business Expense Categories</option>
            </select>
            <input
              type="text"
              required
              placeholder="New item value..."
              value={newCatVal}
              onChange={(e) => setNewCatVal(e.target.value)}
              className="h-9 w-64 rounded-md border border-slate-300 px-3 text-xs"
            />
            <button type="submit" className="inline-flex items-center gap-1 rounded-md bg-[#0f1e36] px-3.5 text-xs font-medium text-white">
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(['units', 'itemCategories', 'inwardExpenseCategories', 'outwardExpenseCategories', 'incomeCategories', 'businessExpenseCategories'] as const).map(
              (group) => (
                <div key={group} className="rounded-md border border-slate-200 p-3 text-xs">
                  <div className="mb-2 font-semibold capitalize text-slate-800">{group.replace(/([A-Z])/g, ' $1')}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeCompany.categories[group].map((val) => (
                      <span key={val} className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-700">
                        {val}
                        <button type="button" onClick={() => handleRemoveDynamicItem(group, val)} className="text-slate-400 hover:text-rose-600">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )
            )}
          </div>
        </Card>
      )}

      {tab === 'users' && (
        <Card
          title={t('settings', 'tabUsers')}
          headerAction={
            (activeCompany.allowAdditionalUsers || currentUser.role === 'super_admin') && (
              <button
                type="button"
                onClick={() => setUserModal(true)}
                className="inline-flex items-center gap-1 rounded-md bg-[#0f1e36] px-3 py-1.5 text-xs font-medium text-white"
              >
                <Users className="h-3.5 w-3.5" /> Add User
              </button>
            )
          }
        >
          {!activeCompany.allowAdditionalUsers && currentUser.role !== 'super_admin' && (
            <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              {t('settings', 'usersLockedNotice')}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3 py-2 text-start font-medium">Username</th>
                  <th className="px-3 py-2 text-start font-medium">Full Name</th>
                  <th className="px-3 py-2 text-start font-medium">Role</th>
                  <th className="px-3 py-2 text-start font-medium">Email</th>
                  <th className="px-3 py-2 text-center font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {companyUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2 font-mono font-semibold text-slate-800">{u.username}</td>
                    <td className="px-3 py-2">{u.fullName}</td>
                    <td className="px-3 py-2 capitalize">{u.role.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-2 text-slate-600">{u.email}</td>
                    <td className="px-3 py-2 text-center"><StatusBadge status={u.isActive ? 'active' : 'inactive'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'page_security' && (
        <Card title={t('settings', 'tabPageSecurity')} subtitle={t('settings', 'pageSecurityDesc')}>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {PROTECTABLE_MODULES.map((mod) => {
              const rule = db.pageSecurityRules.find(
                (r) => r.companyId === cid && r.moduleKey === mod && r.isLocked
              );
              return (
                <div key={mod} className="flex items-center justify-between rounded-md border border-slate-200 p-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Shield className={`h-4 w-4 ${rule ? 'text-amber-600' : 'text-slate-400'}`} />
                    <div>
                      <div className="font-semibold text-slate-800">{t('nav', mod)}</div>
                      <div className="text-[11px] text-slate-500">{rule ? 'Password Protected' : 'Open Access'}</div>
                    </div>
                  </div>
                  {rule ? (
                    <button
                      type="button"
                      onClick={() =>
                        confirmAction({
                          title: 'Remove Page Password',
                          message: `Remove password protection from ${t('nav', mod)}?`,
                          onConfirm: () => {
                            const next = removePageSecurityPassword(db, currentUser, cid, mod);
                            setDb(next);
                            notify('success', `Removed lock from ${t('nav', mod)}.`);
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700"
                    >
                      <Unlock className="h-3 w-3" /> Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLockModalModule(mod);
                        setPagePass('');
                      }}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Lock className="h-3 w-3" /> Protect
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {tab === 'backup' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card title={t('settings', 'backupExportTitle')}>
            <p className="mb-4 text-xs leading-relaxed text-slate-600">{t('settings', 'backupExportDesc')}</p>
            <div className="mb-4 rounded-md bg-slate-50 p-3 text-xs text-slate-600">
              <div>Tenant ID: <strong className="font-mono">{activeCompany.companyCode}</strong></div>
              <div>Includes: Warehouses, Parties, Suppliers, Inwards, Stock Lots, Dispatches, Ledgers, Payments, Income/Expenses, Security Rules</div>
            </div>
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-2 rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white hover:bg-[#172d4f]"
            >
              <Download className="h-4 w-4" />
              {t('settings', 'downloadBackup')}
            </button>
          </Card>

          <Card title={t('settings', 'backupImportTitle')}>
            <p className="mb-4 text-xs leading-relaxed text-slate-600">{t('settings', 'backupImportDesc')}</p>
            <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Warning: Restoring validates SHA-256 checksum & Company ID isolation before replacing current tenant records.
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50">
              <Upload className="h-4 w-4" />
              {t('settings', 'uploadBackup')}
              <input type="file" accept=".json,application/json" onChange={handleRestoreFile} className="hidden" />
            </label>
            {restoreProgress && (
              <div className="mt-3 flex items-center gap-2 text-xs font-medium text-emerald-700">
                <Database className="h-4 w-4" /> {restoreProgress}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'activity' && <ActivityLogModule />}

      {tab === 'subscription' && (
        <Card title={t('settings', 'tabSubscription')}>
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded bg-slate-50 p-3">
              <div className="text-slate-500">Plan</div>
              <div className="mt-1 font-semibold uppercase text-slate-900">{subInfo.subscription?.planName ?? '—'}</div>
            </div>
            <div className="rounded bg-slate-50 p-3">
              <div className="text-slate-500">Status</div>
              <div className="mt-1"><StatusBadge status={subInfo.subscription?.status ?? 'inactive'} /></div>
            </div>
            <div className="rounded bg-slate-50 p-3">
              <div className="text-slate-500">Expiry Date</div>
              <div className="mt-1 font-semibold text-slate-900">{subInfo.subscription?.expiryDate ?? '—'}</div>
            </div>
            <div className="rounded bg-slate-50 p-3">
              <div className="text-slate-500">User Limit</div>
              <div className="mt-1 font-semibold text-slate-900">
                {companyUsers.length} / {activeCompany.maxUsers} ({activeCompany.allowAdditionalUsers ? 'Multi-user Enabled' : 'Single Admin Only'})
              </div>
            </div>
          </div>
        </Card>
      )}

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Create Tenant User" size="md">
        <form onSubmit={handleCreateUser} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Username *</label>
              <input type="text" required value={uUsername} onChange={(e) => setUUsername(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Role *</label>
              <select value={uRole} onChange={(e) => setURole(e.target.value as Exclude<UserRole, 'super_admin'>)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                <option value="company_admin">Company Admin</option>
                <option value="warehouse_manager">Warehouse Manager</option>
                <option value="accountant">Accountant</option>
                <option value="inward_operator">Inward Operator</option>
                <option value="dispatch_operator">Dispatch Operator</option>
                <option value="viewer">Viewer</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Full Name *</label>
            <input type="text" required value={uFullName} onChange={(e) => setUFullName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email *</label>
              <input type="email" required value={uEmail} onChange={(e) => setUEmail(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
              <input type="text" value={uPhone} onChange={(e) => setUPhone(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Password *</label>
            <input type="password" required minLength={6} value={uPassword} onChange={(e) => setUPassword(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUserModal(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">{t('app', 'save')}</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(lockModalModule)}
        onClose={() => setLockModalModule(null)}
        title={lockModalModule ? `Protect ${t('nav', lockModalModule)}` : ''}
        size="md"
      >
        <form onSubmit={handleSetPageLock} className="space-y-3">
          <p className="text-xs text-slate-600">
            Set an additional password to protect access to this module. Stored using salted SHA-256 hashing.
          </p>
          <input
            type="password"
            required
            minLength={4}
            placeholder="Enter new page password (min 4 chars)"
            value={pagePass}
            onChange={(e) => setPagePass(e.target.value)}
            className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLockModalModule(null)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">Lock Page</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

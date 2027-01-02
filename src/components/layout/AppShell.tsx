import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  Container,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  Truck,
  Users,
  Warehouse,
  X,
  BarChart3,
} from 'lucide-react';
import { useWms } from '../../context/WmsContext';
import type { ModuleKey } from '../../types/wms';

interface NavItem {
  key: ModuleKey;
  icon: React.ComponentType<{ className?: string }>;
  superAdminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', icon: LayoutDashboard },
  { key: 'inward', icon: Container },
  { key: 'dispatch', icon: Truck },
  { key: 'warehouses', icon: Warehouse },
  { key: 'parties', icon: Users },
  { key: 'ledger', icon: BookOpen },
  { key: 'reports', icon: FileSpreadsheet },
  { key: 'settings', icon: Settings },
  { key: 'super_admin', icon: ShieldAlert, superAdminOnly: true },
];

export const AppShell: React.FC<{
  activeModule: ModuleKey;
  onSelectModule: (m: ModuleKey) => void;
  children: React.ReactNode;
}> = ({ activeModule, onSelectModule, children }) => {
  const {
    db,
    currentUser,
    activeCompany,
    setImpersonatedCompanyId,
    language,
    setLanguage,
    t,
    signOut,
    isModuleLocked,
  } = useWms();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (item.superAdminOnly) return currentUser?.role === 'super_admin';
    return true;
  });

  // Global search across parties, phones, containers, vehicles, receipts, items, suppliers, warehouses, dates
  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q || !activeCompany) return [];
    const cid = activeCompany.id;
    const hits: { label: string; sub: string; module: ModuleKey }[] = [];

    for (const p of db.parties.filter((x) => x.companyId === cid)) {
      if (
        p.name.toLowerCase().includes(q) ||
        p.mobile.toLowerCase().includes(q) ||
        p.partyCode.toLowerCase().includes(q)
      ) {
        hits.push({ label: `${p.partyCode} — ${p.name}`, sub: `Party • ${p.mobile}`, module: 'parties' });
      }
    }
    for (const s of db.suppliers.filter((x) => x.companyId === cid)) {
      if (s.name.toLowerCase().includes(q) || s.supplierCode.toLowerCase().includes(q)) {
        hits.push({ label: `${s.supplierCode} — ${s.name}`, sub: `Supplier • ${s.contactNumber}`, module: 'parties' });
      }
    }
    for (const w of db.warehouses.filter((x) => x.companyId === cid)) {
      if (w.name.toLowerCase().includes(q) || w.code.toLowerCase().includes(q)) {
        hits.push({ label: `${w.code} — ${w.name}`, sub: `Warehouse • ${w.location}`, module: 'warehouses' });
      }
    }
    for (const r of db.inwardReceipts.filter((x) => x.companyId === cid)) {
      if (
        r.receiptNumber.toLowerCase().includes(q) ||
        r.containerNumber.toLowerCase().includes(q) ||
        r.vehicleNumber.toLowerCase().includes(q) ||
        r.receivedAt.slice(0, 10).includes(q)
      ) {
        hits.push({
          label: `${r.receiptNumber} (${r.containerNumber})`,
          sub: `Inward • Vehicle ${r.vehicleNumber} • ${r.receivedAt.slice(0, 10)}`,
          module: 'inward',
        });
      }
    }
    for (const d of db.dispatchReceipts.filter((x) => x.companyId === cid)) {
      if (
        d.receiptNumber.toLowerCase().includes(q) ||
        d.containerNumber.toLowerCase().includes(q) ||
        d.vehicleNumber.toLowerCase().includes(q) ||
        d.dispatchedAt.slice(0, 10).includes(q)
      ) {
        hits.push({
          label: `${d.receiptNumber} (${d.containerNumber})`,
          sub: `Dispatch • Vehicle ${d.vehicleNumber}`,
          module: 'dispatch',
        });
      }
    }
    for (const lot of db.stockLots.filter((x) => x.companyId === cid)) {
      if (
        lot.itemName.toLowerCase().includes(q) ||
        lot.itemCode.toLowerCase().includes(q) ||
        lot.barcode.toLowerCase().includes(q)
      ) {
        hits.push({
          label: `${lot.itemCode} — ${lot.itemName}`,
          sub: `Stock • Avail ${lot.availableQty} ${lot.unit} • ${lot.containerNumber}`,
          module: 'warehouses',
        });
      }
    }
    return hits.slice(0, 12);
  }, [globalQuery, activeCompany, db]);

  const sidebarContent = (
    <div className="sidebar-gradient flex h-full flex-col text-slate-200 shadow-xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 via-indigo-500 to-teal-400 text-white shadow-md shadow-indigo-900/40">
            <BarChart3 className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-bold leading-tight tracking-tight text-white">{t('app', 'brand')}</div>
            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[10px] text-sky-200/80">
              <span className="animate-pulse-soft inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {activeCompany?.companyCode || 'SAAS'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded p-1 text-slate-400 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.key;
          const locked = isModuleLocked(item.key);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectModule(item.key);
                setMobileNavOpen(false);
              }}
              className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-start text-xs font-medium transition-all duration-200 ${
                active
                  ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/90 text-white shadow-md shadow-blue-950/40'
                  : 'text-slate-300 hover:translate-x-0.5 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                    active ? 'bg-white/20 text-white' : 'bg-white/5 text-sky-300/80 group-hover:bg-white/10 group-hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="truncate">{t('nav', item.key)}</span>
              </span>
              {locked && <Lock className="h-3 w-3 shrink-0 text-amber-400" />}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 bg-black/15 p-3 text-[11px] text-slate-400">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-[11px] font-bold text-white">
            {(currentUser?.fullName || 'U').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="truncate font-semibold text-slate-100">{currentUser?.fullName}</div>
            <div className="truncate capitalize text-sky-200/70">{currentUser?.role.replace(/_/g, ' ')}</div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-60 shrink-0 border-e border-slate-200 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{sidebarContent}</div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Enterprise Utility Bar */}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Global Search */}
              <div className="relative w-56 sm:w-80 md:w-96">
                <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={globalQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder={t('app', 'searchPlaceholder')}
                  className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pe-3 ps-8 text-xs text-slate-800 outline-none focus:border-[#0f1e36] focus:bg-white"
                />
                {searchFocused && globalQuery.trim().length > 0 && (
                  <div className="absolute start-0 top-9 z-50 max-h-72 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
                    {searchResults.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-slate-400">{t('app', 'noResults')}</div>
                    ) : (
                      searchResults.map((hit, i) => (
                        <button
                          key={i}
                          type="button"
                          onMouseDown={() => {
                            onSelectModule(hit.module);
                            setGlobalQuery('');
                          }}
                          className="flex w-full flex-col border-b border-slate-50 px-3 py-2 text-start hover:bg-slate-50"
                        >
                          <span className="text-xs font-medium text-slate-800">{hit.label}</span>
                          <span className="text-[11px] text-slate-400">{hit.sub}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* Super Admin Company Context Switcher */}
              {currentUser?.role === 'super_admin' && db.companies.length > 0 && (
                <div className="hidden items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 md:flex">
                  <Building2 className="h-3.5 w-3.5 text-[#0f1e36]" />
                  <select
                    value={activeCompany?.id ?? ''}
                    onChange={(e) => setImpersonatedCompanyId(e.target.value)}
                    className="bg-transparent text-xs font-medium text-slate-700 outline-none"
                  >
                    {db.companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyCode} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Language Switcher */}
              <div className="flex items-center overflow-hidden rounded-md border border-slate-200">
                <span className="hidden items-center px-2 text-slate-400 sm:flex">
                  <Globe className="h-3.5 w-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-2 py-1 text-[11px] font-medium ${
                    language === 'en' ? 'bg-[#0f1e36] text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('ur')}
                  className={`px-2 py-1 text-[11px] font-medium ${
                    language === 'ur' ? 'bg-[#0f1e36] text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  اردو
                </button>
              </div>

              <button
                type="button"
                onClick={signOut}
                title={t('app', 'logout')}
                className="flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('app', 'logout')}</span>
              </button>
            </div>
          </div>

          {/* 3PL Custody Mode Strip */}
          <div className="flex items-center justify-between border-t border-slate-100 bg-gradient-to-r from-indigo-50/70 via-sky-50/60 to-emerald-50/50 px-4 py-1 text-[11px] text-slate-600 sm:px-6">
            <span className="flex items-center gap-2 truncate font-semibold text-slate-700">
              <span className="animate-pulse-soft inline-block h-2 w-2 rounded-full bg-emerald-500" />
              {activeCompany?.name || 'Platform Console'}
            </span>
            <span className="hidden truncate text-indigo-700/80 sm:inline">{t('app', 'thirdPartyNotice')}</span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
};

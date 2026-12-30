import React, { useState } from 'react';
import { Globe, LogOut, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AuthGate } from './components/auth/AuthGate';
import { AppShell } from './components/layout/AppShell';
import { ConfirmDialog, PageLockGate, ToastContainer } from './components/ui/Primitives';
import { useWms, WmsProvider } from './context/WmsContext';
import { AccountsBillingHub } from './modules/AccountsBillingHub';
import { DashboardModule } from './modules/DashboardModule';
import { DispatchModule } from './modules/DispatchModule';
import { InwardModule } from './modules/InwardModule';
import { PartiesSuppliersHub } from './modules/PartiesSuppliersHub';
import { ReportsModule } from './modules/PartyRankingAndReportsModule';
import { SettingsModule } from './modules/SettingsModule';
import { SuperAdminModule } from './modules/SuperAdminModule';
import { WarehousesStockHub } from './modules/WarehousesStockHub';
import type { ModuleKey } from './types/wms';

const SuperAdminShell: React.FC = () => {
  const { currentUser, language, setLanguage, signOut, t } = useWms();
  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-[#0f1e36] text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight tracking-tight">{t('app', 'brand')} — Super Admin</div>
              <div className="text-[10px] text-sky-200/80">SaaS Client & Subscription Control</div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden text-xs text-slate-300 sm:inline">{currentUser?.fullName}</span>
            <div className="flex items-center overflow-hidden rounded-md border border-white/15 bg-white/5">
              <span className="hidden items-center px-2 text-slate-300 sm:flex">
                <Globe className="h-3.5 w-3.5" />
              </span>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2 py-1 text-[11px] font-medium ${
                  language === 'en' ? 'bg-white text-[#0f1e36]' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('ur')}
                className={`px-2 py-1 text-[11px] font-medium ${
                  language === 'ur' ? 'bg-white text-[#0f1e36]' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                اردو
              </button>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('app', 'logout')}</span>
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
        <SuperAdminModule />
      </main>
    </div>
  );
};

const SubscriptionBlockedScreen: React.FC = () => {
  const { subscriptionBlock, refreshSubscriptionStatus, signOut, t } = useWms();
  const [checking, setChecking] = useState(false);

  const handleRecheck = async () => {
    setChecking(true);
    try {
      await refreshSubscriptionStatus();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-7 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Subscription Inactive / Expired</h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          {subscriptionBlock.company?.name ? (
            <>
              <span className="font-semibold text-slate-800">{subscriptionBlock.company.name}</span> ka access abhi band hai.
            </>
          ) : (
            'Aap ki company ka subscription access abhi band hai.'
          )}
        </p>
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-start text-xs text-slate-700">
          <div><span className="font-medium text-slate-500">Status:</span> {subscriptionBlock.reason ?? 'Subscription inactive'}</div>
          {subscriptionBlock.subscription?.expiryDate && (
            <div className="mt-1">
              <span className="font-medium text-slate-500">Expiry Date:</span> {subscriptionBlock.subscription.expiryDate}
            </div>
          )}
        </div>
        <p className="mt-4 text-[11px] text-slate-500">
          Monthly payment clear hone ke baad administrator se rabta karein aur neeche Check Status button dabayein.
        </p>
        <div className="mt-5 flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleRecheck()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white hover:bg-[#172d4f] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            Check Status
          </button>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t('app', 'logout')}
          </button>
        </div>
      </div>
    </div>
  );
};

const WmsRouter: React.FC = () => {
  const { ready, currentUser, subscriptionBlock } = useWms();
  const [moduleSelection, setModuleSelection] = useState<{ userId: string; module: ModuleKey } | null>(null);
  const activeModule = moduleSelection && moduleSelection.userId === currentUser?.id
    ? moduleSelection.module
    : 'dashboard';
  const setActiveModule = (module: ModuleKey) => {
    if (currentUser) setModuleSelection({ userId: currentUser.id, module });
  };
  const [subTab, setSubTab] = useState<string | null>(null);
  const [selectedLedgerPartyId, setSelectedLedgerPartyId] = useState<string | null>(null);
  const [preselectedDispatchInwardId, setPreselectedDispatchInwardId] = useState<string | null>(null);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs text-slate-500">
        Initializing VaultWMS Enterprise Workspace...
      </div>
    );
  }

  if (!currentUser) {
    return <AuthGate />;
  }

  // Dedicated SaaS Owner Super Dashboard (NO warehouse software pages)
  if (currentUser.role === 'super_admin') {
    return <SuperAdminShell />;
  }

  // Live subscription gate for client companies
  if (subscriptionBlock.isBlocked) {
    return <SubscriptionBlockedScreen />;
  }

  const handleNavigate = (mod: ModuleKey, tab?: string) => {
    setActiveModule(mod);
    setSubTab(tab ?? null);
  };

  const handleOpenLedger = (partyId: string) => {
    setSelectedLedgerPartyId(partyId);
    setSubTab('ledger');
    setActiveModule('ledger');
  };

  const handleQuickDispatch = (inwardReceiptId: string) => {
    setPreselectedDispatchInwardId(inwardReceiptId);
    setActiveModule('dispatch');
  };

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardModule onNavigate={handleNavigate} />;
      case 'inward':
        return <InwardModule onNavigate={handleNavigate} />;
      case 'dispatch':
        return (
          <DispatchModule
            preselectedInwardId={preselectedDispatchInwardId}
            clearPreselected={() => setPreselectedDispatchInwardId(null)}
          />
        );
      case 'warehouses':
        return <WarehousesStockHub initialTab={subTab} onQuickDispatch={handleQuickDispatch} />;
      case 'parties':
        return (
          <PartiesSuppliersHub
            initialTab={subTab}
            onOpenLedger={handleOpenLedger}
            onNavigate={handleNavigate}
          />
        );
      case 'ledger':
        return <AccountsBillingHub initialTab={subTab} initialPartyId={selectedLedgerPartyId} />;
      case 'reports':
        return <ReportsModule />;
      case 'settings':
        return <SettingsModule />;
      case 'super_admin':
        return <SuperAdminModule />;
      default:
        return <DashboardModule onNavigate={handleNavigate} />;
    }
  };

  return (
    <AppShell
      activeModule={activeModule}
      onSelectModule={(m) => {
        setSubTab(null);
        setActiveModule(m);
      }}
    >
      <PageLockGate moduleKey={activeModule}>{renderModule()}</PageLockGate>
    </AppShell>
  );
};

export function App() {
  return (
    <WmsProvider>
      <WmsRouter />
      <ConfirmDialog />
      <ToastContainer />
    </WmsProvider>
  );
}

export default App;

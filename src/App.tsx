import React, { useState } from 'react';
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

const WmsRouter: React.FC = () => {
  const { ready, currentUser } = useWms();
  const [moduleSelection, setModuleSelection] = useState<{ userId: string; module: ModuleKey } | null>(null);
  const activeModule = moduleSelection && moduleSelection.userId === currentUser?.id
    ? moduleSelection.module
    : currentUser?.role === 'super_admin' ? 'super_admin' : 'dashboard';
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

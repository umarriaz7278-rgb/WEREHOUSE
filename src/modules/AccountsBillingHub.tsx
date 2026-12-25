import React, { useEffect, useState } from 'react';
import { BookOpen, CalendarClock, CreditCard, Wallet } from 'lucide-react';
import { PageHeader } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { IncomeExpensesModule } from './IncomeExpensesModule';
import { PartyLedgerModule, PaymentsModule, StorageChargesModule } from './LedgerPaymentsStorageModule';

export type AccountsTab = 'ledger' | 'payments' | 'storage' | 'finance';

export const AccountsBillingHub: React.FC<{
  initialTab?: string | null;
  initialPartyId?: string | null;
}> = ({ initialTab, initialPartyId }) => {
  const { t } = useWms();
  const [tab, setTab] = useState<AccountsTab>((initialTab as AccountsTab) || 'ledger');

  useEffect(() => {
    if (initialTab && ['ledger', 'payments', 'storage', 'finance'].includes(initialTab)) {
      setTab(initialTab as AccountsTab);
    }
  }, [initialTab]);

  const tabs: { key: AccountsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'ledger', label: 'Party Ledger', icon: BookOpen },
    { key: 'payments', label: t('nav', 'payments'), icon: CreditCard },
    { key: 'storage', label: t('nav', 'storage_charges'), icon: CalendarClock },
    { key: 'finance', label: t('nav', 'income_expenses'), icon: Wallet },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={t('nav', 'ledger')} subtitle={t('ledger', 'subtitle')} />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          return (
            <button
              key={tb.key}
              type="button"
              onClick={() => setTab(tb.key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                tab === tb.key
                  ? 'bg-[#0f1e36] text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tb.label}
            </button>
          );
        })}
      </div>

      {tab === 'ledger' && <PartyLedgerModule initialPartyId={initialPartyId} />}
      {tab === 'payments' && <PaymentsModule />}
      {tab === 'storage' && <StorageChargesModule />}
      {tab === 'finance' && <IncomeExpensesModule />}
    </div>
  );
};

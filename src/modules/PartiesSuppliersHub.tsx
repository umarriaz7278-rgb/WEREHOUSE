import React, { useEffect, useState } from 'react';
import { PackageCheck, Users } from 'lucide-react';
import { PageHeader } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import type { ModuleKey } from '../types/wms';
import { PartiesModule, SuppliersModule } from './PartiesSuppliersModule';

export const PartiesSuppliersHub: React.FC<{
  initialTab?: string | null;
  onOpenLedger: (partyId: string) => void;
  onNavigate?: (m: ModuleKey) => void;
}> = ({ initialTab, onOpenLedger, onNavigate }) => {
  const { t } = useWms();
  const [tab, setTab] = useState<'parties' | 'suppliers'>(
    initialTab === 'suppliers' ? 'suppliers' : 'parties'
  );

  useEffect(() => {
    if (initialTab === 'parties' || initialTab === 'suppliers') {
      setTab(initialTab);
    }
  }, [initialTab]);

  return (
    <div className="space-y-4">
      <PageHeader title={t('nav', 'parties')} subtitle={t('parties', 'subtitle')} />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('parties')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
            tab === 'parties'
              ? 'bg-[#0f1e36] text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Parties (Goods Owners)
        </button>
        <button
          type="button"
          onClick={() => setTab('suppliers')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
            tab === 'suppliers'
              ? 'bg-[#0f1e36] text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <PackageCheck className="h-3.5 w-3.5" />
          {t('nav', 'suppliers')}
        </button>
      </div>

      {tab === 'parties' ? (
        <PartiesModule onOpenLedger={onOpenLedger} onNavigate={onNavigate} />
      ) : (
        <SuppliersModule />
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Printer, QrCode, Search } from 'lucide-react';
import { BarcodeSvg, Card, PageHeader, QrCodeImg, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { formatDate } from '../utils/formatters';

export const BarcodesModule: React.FC<{ onQuickDispatch: (inwardReceiptId: string) => void }> = ({ onQuickDispatch }) => {
  const { db, activeCompany, t } = useWms();
  const cid = activeCompany?.id ?? '';

  const [scanInput, setScanInput] = useState('');
  const lots = db.stockLots.filter((l) => l.companyId === cid);
  const warehouses = db.warehouses.filter((w) => w.companyId === cid);
  const locations = db.warehouseLocations.filter((l) => l.companyId === cid);

  const matchedLots = useMemo(() => {
    const q = scanInput.trim().toLowerCase();
    if (!q) return lots.slice(0, 12);
    return lots.filter(
      (l) =>
        l.barcode.toLowerCase().includes(q) ||
        l.itemCode.toLowerCase().includes(q) ||
        l.containerNumber.toLowerCase().includes(q) ||
        l.inwardReceiptNumber.toLowerCase().includes(q) ||
        l.itemName.toLowerCase().includes(q)
    );
  }, [lots, scanInput]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('barcodes', 'title')}
        subtitle={t('barcodes', 'subtitle')}
        actions={
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white"
          >
            <Printer className="h-3.5 w-3.5" /> {t('app', 'print')} Labels
          </button>
        }
      />

      <Card>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder={t('barcodes', 'scanPlaceholder')}
              className="h-9 w-full rounded-md border border-slate-300 pe-3 ps-9 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
          <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <QrCode className="h-3.5 w-3.5" /> USB / Handheld Scanner Ready
          </span>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {matchedLots.map((lot) => {
          const party = db.parties.find((p) => p.id === lot.partyId)?.name ?? '—';
          const wh = warehouses.find((w) => w.id === lot.warehouseId)?.name ?? '—';
          const loc = locations.find((l) => l.id === lot.locationId)?.code;
          const qrPayload = JSON.stringify({
            receipt: lot.inwardReceiptNumber,
            container: lot.containerNumber,
            item: lot.itemCode,
            party,
            wh,
            avail: lot.availableQty,
          });
          return (
            <div key={lot.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900">{lot.itemName}</div>
                  <div className="font-mono text-[11px] text-slate-500">{lot.inwardReceiptNumber} • {lot.containerNumber}</div>
                  <div className="mt-1 text-[11px] text-slate-600">{party}</div>
                  <div className="text-[11px] text-slate-500">{wh}{loc ? ` (${loc})` : ''} • Avail: {lot.availableQty} {lot.unit}</div>
                </div>
                <QrCodeImg value={qrPayload} size={74} />
              </div>
              <div className="mt-3 border-t border-slate-100 pt-2">
                <BarcodeSvg value={lot.barcode} height={34} />
              </div>
              {lot.availableQty > 0 && (
                <button
                  type="button"
                  onClick={() => onQuickDispatch(lot.inwardReceiptId)}
                  className="mt-2 w-full rounded border border-slate-200 py-1 text-[11px] font-medium text-[#0f1e36] hover:bg-slate-50"
                >
                  Open Dispatch for This Container
                </button>
              )}
            </div>
          );
        })}
      </div>

      {locations.length > 0 && (
        <Card title="Warehouse Location Codes">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {locations.map((loc) => (
              <div key={loc.id} className="flex flex-col items-center rounded border border-slate-200 p-2.5 text-center text-xs">
                <QrCodeImg value={`LOC:${loc.code}:${loc.name}`} size={68} />
                <div className="mt-1.5 font-mono font-semibold text-[#0f1e36]">{loc.code}</div>
                <div className="text-[10px] text-slate-500">{loc.name}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};

export const ActivityLogModule: React.FC = () => {
  const { db, currentUser, activeCompany, t } = useWms();
  const [moduleFilter, setModuleFilter] = useState('');
  const [query, setQuery] = useState('');

  const logs = db.activityLogs
    .filter((l) => (currentUser?.role === 'super_admin' ? true : l.companyId === activeCompany?.id))
    .filter((l) => (!moduleFilter ? true : l.module === moduleFilter))
    .filter((l) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        l.username.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
      );
    });

  const modules = Array.from(new Set(db.activityLogs.map((l) => l.module)));

  return (
    <div className="space-y-4">
      <PageHeader title={t('activity', 'title')} subtitle={t('activity', 'subtitle')} />

      <Card>
        <div className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search user, action, details..."
            className="h-8 rounded-md border border-slate-200 px-3 text-xs outline-none focus:border-[#0f1e36]"
          />
          <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="h-8 rounded-md border border-slate-200 px-2.5 text-xs">
            <option value="">All Modules</option>
            {modules.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('activity', 'timestamp')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('activity', 'user')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('activity', 'role')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('activity', 'module')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('activity', 'action')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('activity', 'details')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-slate-400">{t('app', 'noResults')}</td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-500">
                      {formatDate(l.createdAt, activeCompany?.dateFormat, true)}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900">{l.username}</td>
                    <td className="px-3 py-2 capitalize text-slate-600">{l.userRole.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-2"><StatusBadge status={l.module} variant="neutral" /></td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-700">{l.action}</td>
                    <td className="px-3 py-2 text-slate-600">{l.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

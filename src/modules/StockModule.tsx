import React, { useMemo, useState } from 'react';
import { Boxes, FileDown, FileSpreadsheet, Package, Search, Truck, Wallet } from 'lucide-react';
import { Card, PageHeader } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { exportTableToExcel, exportTableToPdf } from '../services/exportService';
import type { InwardItem, StockLot } from '../types/wms';
import { formatCurrency, formatNumber } from '../utils/formatters';

export function getLotValuation(
  lot: StockLot,
  inwardItems: InwardItem[]
): { unitRate: number; stockValue: number; isFixed: boolean } {
  const src = inwardItems.find((i) => i.id === lot.inwardItemId);
  if (!src) return { unitRate: 0, stockValue: 0, isFixed: false };
  const rate = Math.max(0, Number(src.referenceRate) || 0);
  if (src.chargeType === 'fixed') {
    const unitRate = src.quantity > 0 ? rate / src.quantity : rate;
    return {
      unitRate: Math.round(unitRate * 100) / 100,
      stockValue: Math.round(unitRate * lot.availableQty * 100) / 100,
      isFixed: true,
    };
  }
  return {
    unitRate: rate,
    stockValue: Math.round(lot.availableQty * rate * 100) / 100,
    isFixed: false,
  };
}

export const StockModule: React.FC<{
  onQuickDispatch: (inwardReceiptId: string) => void;
  controlledWarehouseId?: string;
  onControlledWarehouseChange?: (id: string) => void;
  controlledPartyId?: string;
  onControlledPartyChange?: (id: string) => void;
  controlledItemName?: string;
  onControlledItemChange?: (itemName: string) => void;
  embedded?: boolean;
}> = ({
  onQuickDispatch,
  controlledWarehouseId,
  onControlledWarehouseChange,
  controlledPartyId,
  onControlledPartyChange,
  controlledItemName,
  onControlledItemChange,
  embedded = false,
}) => {
  const { db, activeCompany, t } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const [internalPartyFilter, setInternalPartyFilter] = useState('');
  const [internalWarehouseFilter, setInternalWarehouseFilter] = useState('');
  const [internalItemFilter, setInternalItemFilter] = useState('');

  const partyFilter = controlledPartyId !== undefined ? controlledPartyId : internalPartyFilter;
  const setPartyFilter = onControlledPartyChange ?? setInternalPartyFilter;
  const warehouseFilter = controlledWarehouseId !== undefined ? controlledWarehouseId : internalWarehouseFilter;
  const setWarehouseFilter = onControlledWarehouseChange ?? setInternalWarehouseFilter;
  const itemFilter = controlledItemName !== undefined ? controlledItemName : internalItemFilter;
  const setItemFilter = onControlledItemChange ?? setInternalItemFilter;

  const [query, setQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(true);

  const parties = db.parties.filter((p) => p.companyId === cid);
  const warehouses = db.warehouses.filter((w) => w.companyId === cid);
  const inwardItems = db.inwardItems.filter((i) => i.companyId === cid);

  const uniqueItemNames = useMemo(() => {
    const names = new Set<string>();
    for (const l of db.stockLots) {
      if (l.companyId === cid && (!onlyAvailable || l.availableQty > 0)) {
        names.add(l.itemName);
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [db.stockLots, cid, onlyAvailable]);

  const enrichedLots = useMemo(() => {
    return db.stockLots
      .filter((l) => l.companyId === cid)
      .filter((l) => (!onlyAvailable ? true : l.availableQty > 0))
      .filter((l) => (!partyFilter ? true : l.partyId === partyFilter))
      .filter((l) => (!warehouseFilter ? true : l.warehouseId === warehouseFilter))
      .filter((l) => (!itemFilter ? true : l.itemName.toLowerCase() === itemFilter.toLowerCase()))
      .filter((l) => {
        if (!query.trim()) return true;
        const q = query.toLowerCase();
        return (
          l.itemName.toLowerCase().includes(q) ||
          l.itemCode.toLowerCase().includes(q) ||
          l.containerNumber.toLowerCase().includes(q) ||
          l.inwardReceiptNumber.toLowerCase().includes(q) ||
          l.barcode.toLowerCase().includes(q)
        );
      })
      .map((lot) => ({
        lot,
        ...getLotValuation(lot, inwardItems),
      }));
  }, [db.stockLots, cid, onlyAvailable, partyFilter, warehouseFilter, itemFilter, query, inwardItems]);

  const summary = useMemo(() => {
    const totalReceived = enrichedLots.reduce((s, x) => s + x.lot.receivedQty, 0);
    const totalDispatched = enrichedLots.reduce((s, x) => s + x.lot.dispatchedQty, 0);
    const totalAvailable = enrichedLots.reduce((s, x) => s + x.lot.availableQty, 0);
    const totalValue = Math.round(enrichedLots.reduce((s, x) => s + x.stockValue, 0) * 100) / 100;
    const avgRate = totalAvailable > 0 ? Math.round((totalValue / totalAvailable) * 100) / 100 : 0;
    const uniqueContainers = new Set(enrichedLots.map((x) => x.lot.containerNumber)).size;
    const uniqueParties = new Set(enrichedLots.map((x) => x.lot.partyId)).size;
    const units = new Set(enrichedLots.map((x) => x.lot.unit));
    const unitLabel = units.size === 1 ? Array.from(units)[0] : 'Units';

    const labelParts: string[] = [];
    if (query.trim()) labelParts.push(`Search: "${query.trim()}"`);
    if (itemFilter) labelParts.push(`Item: ${itemFilter}`);
    if (partyFilter) labelParts.push(`Party: ${parties.find((p) => p.id === partyFilter)?.name ?? ''}`);
    if (warehouseFilter) labelParts.push(`Warehouse: ${warehouses.find((w) => w.id === warehouseFilter)?.name ?? ''}`);

    return {
      heading: labelParts.length > 0 ? labelParts.join('  •  ') : 'All Available Stock Summary',
      isFiltered: labelParts.length > 0,
      totalReceived,
      totalDispatched,
      totalAvailable,
      totalValue,
      avgRate,
      uniqueContainers,
      uniqueParties,
      unitLabel,
    };
  }, [enrichedLots, query, itemFilter, partyFilter, warehouseFilter, parties, warehouses]);

  const exportRows = enrichedLots.map(({ lot: l, unitRate, stockValue }) => ({
    itemCode: l.itemCode,
    itemName: l.itemName,
    party: parties.find((p) => p.id === l.partyId)?.name ?? '',
    container: l.containerNumber,
    inward: l.inwardReceiptNumber,
    warehouse: warehouses.find((w) => w.id === l.warehouseId)?.name ?? '',
    location: db.warehouseLocations.find((loc) => loc.id === l.locationId)?.code ?? '—',
    received: l.receivedQty,
    dispatched: l.dispatchedQty,
    returned: l.returnedQty,
    damaged: l.damagedQty + l.missingQty,
    available: l.availableQty,
    unit: l.unit,
    rate: unitRate.toFixed(2),
    stockValue: stockValue.toFixed(2),
  }));

  const cols = [
    { header: 'Code', key: 'itemCode' },
    { header: 'Item', key: 'itemName' },
    { header: 'Party', key: 'party' },
    { header: 'Container', key: 'container' },
    { header: 'Inward #', key: 'inward' },
    { header: 'Warehouse', key: 'warehouse' },
    { header: 'Rack/Loc', key: 'location' },
    { header: 'Received', key: 'received' },
    { header: 'Dispatched', key: 'dispatched' },
    { header: 'Returned', key: 'returned' },
    { header: 'Damaged/Miss', key: 'damaged' },
    { header: 'Available', key: 'available' },
    { header: 'Unit', key: 'unit' },
    { header: `Rate (${currency})`, key: 'rate' },
    { header: `Stock Value (${currency})`, key: 'stockValue' },
  ];

  const exportButtons = (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => exportTableToExcel('Item-Wise-Stock', cols, exportRows)}
        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
      >
        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
        {t('app', 'exportExcel')}
      </button>
      <button
        type="button"
        onClick={() =>
          exportTableToPdf(
            activeCompany,
            'Item-wise Stock Report',
            summary.heading,
            cols,
            exportRows,
            [
              { label: 'Total Available Qty', value: `${formatNumber(summary.totalAvailable)} ${summary.unitLabel}` },
              { label: 'Total Stock Value', value: formatCurrency(summary.totalValue, currency) },
            ]
          )
        }
        className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#172d4f]"
      >
        <FileDown className="h-3.5 w-3.5" />
        {t('app', 'exportPdf')}
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      {!embedded && (
        <PageHeader
          title={t('stock', 'title')}
          subtitle={t('stock', 'subtitle')}
          actions={exportButtons}
        />
      )}

      {/* Live Search / Filter Summary Heading Banner */}
      <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-r from-[#0f1e36] via-[#172d4f] to-indigo-900 p-4 text-white shadow-md">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-200">
              <Package className="h-3.5 w-3.5" />
              {summary.isFiltered ? 'Filtered Stock Totals' : 'Warehouse Stock Valuation Summary'}
            </div>
            <h3 className="mt-0.5 text-sm font-bold tracking-tight text-white sm:text-base">
              {summary.heading}
            </h3>
          </div>
          {summary.isFiltered && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setItemFilter('');
                setPartyFilter('');
                setWarehouseFilter('');
              }}
              className="self-start rounded-md border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 sm:self-center"
            >
              Reset All Filters
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-[10px] text-sky-200">
              <Boxes className="h-3 w-3" /> Total Available Qty
            </div>
            <div className="mt-0.5 text-base font-bold tabular-nums text-white">
              {formatNumber(summary.totalAvailable)} <span className="text-xs font-medium text-sky-100">{summary.unitLabel}</span>
            </div>
          </div>
          <div className="rounded-lg border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-xs">
            <div className="text-[10px] text-sky-200">Avg. Rate / Unit</div>
            <div className="mt-0.5 text-base font-bold tabular-nums text-amber-300">
              {formatCurrency(summary.avgRate, currency)}
            </div>
          </div>
          <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/20 px-3 py-2 backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-[10px] text-emerald-100">
              <Wallet className="h-3 w-3" /> Total Stock Value
            </div>
            <div className="mt-0.5 text-base font-bold tabular-nums text-emerald-200">
              {formatCurrency(summary.totalValue, currency)}
            </div>
          </div>
          <div className="rounded-lg border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-xs">
            <div className="text-[10px] text-sky-200">Containers / Parties</div>
            <div className="mt-0.5 text-base font-bold tabular-nums text-white">
              {summary.uniqueContainers} <span className="text-xs font-normal text-sky-100">cnt</span> • {summary.uniqueParties}{' '}
              <span className="text-xs font-normal text-sky-100">parties</span>
            </div>
          </div>
        </div>
      </div>

      {embedded && <div className="flex justify-end">{exportButtons}</div>}

      <Card>
        <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search item (e.g. A4), code, container..."
              className="h-8 w-full rounded-md border border-slate-200 pe-3 ps-8 text-xs outline-none focus:border-blue-600"
            />
          </div>
          <select
            value={itemFilter}
            onChange={(e) => setItemFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-200 px-2.5 text-xs outline-none focus:border-blue-600"
          >
            <option value="">All Items ({uniqueItemNames.length})</option>
            {uniqueItemNames.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          <select
            value={partyFilter}
            onChange={(e) => setPartyFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-200 px-2.5 text-xs outline-none focus:border-blue-600"
          >
            <option value="">All Parties</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-200 px-2.5 text-xs outline-none focus:border-blue-600"
          >
            <option value="">All Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="rounded border-slate-300"
            />
            Hide Zero-Stock Lots
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-2.5 py-2 text-start font-medium">{t('inward', 'itemName')}</th>
                <th className="px-2.5 py-2 text-start font-medium">{t('inward', 'party')}</th>
                <th className="px-2.5 py-2 text-start font-medium">{t('stock', 'container')}</th>
                <th className="px-2.5 py-2 text-start font-medium">{t('stock', 'inwardRef')}</th>
                <th className="px-2.5 py-2 text-start font-medium">{t('inward', 'warehouse')}</th>
                <th className="px-2.5 py-2 text-end font-medium">{t('stock', 'received')}</th>
                <th className="px-2.5 py-2 text-end font-medium">{t('stock', 'dispatched')}</th>
                <th className="px-2.5 py-2 text-end font-medium">{t('stock', 'returned')}</th>
                <th className="px-2.5 py-2 text-end font-medium">{t('stock', 'damaged')}</th>
                <th className="px-2.5 py-2 text-end font-medium">{t('stock', 'available')}</th>
                <th className="px-2.5 py-2 text-end font-medium">Rate</th>
                <th className="px-2.5 py-2 text-end font-medium">Stock Value</th>
                <th className="px-2.5 py-2 text-end font-medium">{t('app', 'actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {enrichedLots.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                enrichedLots.map(({ lot: l, unitRate, stockValue, isFixed }) => {
                  const party = parties.find((p) => p.id === l.partyId);
                  const wh = warehouses.find((w) => w.id === l.warehouseId);
                  const loc = db.warehouseLocations.find((x) => x.id === l.locationId);
                  return (
                    <tr key={l.id} className="transition-colors hover:bg-indigo-50/30">
                      <td className="px-2.5 py-2">
                        <div className="font-semibold text-slate-900">{l.itemName}</div>
                        <div className="font-mono text-[10px] text-slate-500">{l.itemCode}</div>
                      </td>
                      <td className="px-2.5 py-2 text-slate-700">{party?.name ?? '—'}</td>
                      <td className="px-2.5 py-2 font-mono text-slate-700">{l.containerNumber}</td>
                      <td className="px-2.5 py-2 font-mono text-[11px] text-slate-600">{l.inwardReceiptNumber}</td>
                      <td className="px-2.5 py-2 text-slate-700">
                        {wh?.name ?? '—'}
                        {loc && <span className="ms-1 rounded bg-slate-100 px-1 text-[10px]">{loc.code}</span>}
                      </td>
                      <td className="px-2.5 py-2 text-end tabular-nums">{formatNumber(l.receivedQty)}</td>
                      <td className="px-2.5 py-2 text-end tabular-nums text-amber-700">{formatNumber(l.dispatchedQty)}</td>
                      <td className="px-2.5 py-2 text-end tabular-nums text-sky-700">{formatNumber(l.returnedQty)}</td>
                      <td className="px-2.5 py-2 text-end tabular-nums text-rose-700">{formatNumber(l.damagedQty + l.missingQty)}</td>
                      <td className="px-2.5 py-2 text-end font-bold tabular-nums text-emerald-700">
                        {formatNumber(l.availableQty)} {l.unit}
                      </td>
                      <td className="px-2.5 py-2 text-end tabular-nums text-indigo-700">
                        {formatCurrency(unitRate, currency)}
                        {isFixed && <span className="ms-0.5 text-[9px] text-slate-400">(fix/u)</span>}
                      </td>
                      <td className="px-2.5 py-2 text-end font-bold tabular-nums text-slate-900">
                        {formatCurrency(stockValue, currency)}
                      </td>
                      <td className="px-2.5 py-2 text-end">
                        {l.availableQty > 0 && (
                          <button
                            type="button"
                            onClick={() => onQuickDispatch(l.inwardReceiptId)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-[#0f1e36] hover:bg-slate-100"
                          >
                            <Truck className="h-3 w-3" />
                            {t('stock', 'quickDispatch')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {enrichedLots.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <td colSpan={5} className="px-2.5 py-2 text-start text-[11px] uppercase tracking-wide text-slate-600">
                    Totals ({enrichedLots.length} lots)
                  </td>
                  <td className="px-2.5 py-2 text-end tabular-nums">{formatNumber(summary.totalReceived)}</td>
                  <td className="px-2.5 py-2 text-end tabular-nums text-amber-700">{formatNumber(summary.totalDispatched)}</td>
                  <td colSpan={2} />
                  <td className="px-2.5 py-2 text-end tabular-nums text-emerald-700">
                    {formatNumber(summary.totalAvailable)} {summary.unitLabel}
                  </td>
                  <td className="px-2.5 py-2 text-end tabular-nums text-indigo-700">
                    {formatCurrency(summary.avgRate, currency)}
                  </td>
                  <td className="px-2.5 py-2 text-end tabular-nums text-emerald-800">
                    {formatCurrency(summary.totalValue, currency)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>
    </div>
  );
};

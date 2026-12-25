import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Boxes, Package, QrCode, RotateCcw, Users, Warehouse } from 'lucide-react';
import { Card, PageHeader } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { BarcodesModule } from './BarcodesAndActivityModule';
import { getLotValuation, StockModule } from './StockModule';
import { AdjustmentsModule, TransfersModule } from './TransfersAdjustmentsModule';
import { WarehousesModule } from './WarehousesModule';

export type WarehouseHubTab = 'stock' | 'setup' | 'transfers' | 'adjustments' | 'barcodes';

export const WarehousesStockHub: React.FC<{
  initialTab?: string | null;
  onQuickDispatch: (inwardReceiptId: string) => void;
}> = ({ initialTab, onQuickDispatch }) => {
  const { db, activeCompany, t } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const [tab, setTab] = useState<WarehouseHubTab>((initialTab as WarehouseHubTab) || 'stock');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [selectedItemName, setSelectedItemName] = useState('');

  useEffect(() => {
    if (initialTab && ['stock', 'setup', 'transfers', 'adjustments', 'barcodes'].includes(initialTab)) {
      setTab(initialTab as WarehouseHubTab);
    }
  }, [initialTab]);

  const warehouses = db.warehouses.filter((w) => w.companyId === cid);
  const parties = db.parties.filter((p) => p.companyId === cid);
  const lots = db.stockLots.filter((l) => l.companyId === cid);
  const inwardItems = db.inwardItems.filter((i) => i.companyId === cid);

  const companyTotals = useMemo(() => {
    let qty = 0;
    let value = 0;
    for (const l of lots) {
      if (l.availableQty <= 0) continue;
      qty += l.availableQty;
      value += getLotValuation(l, inwardItems).stockValue;
    }
    return { qty, value: Math.round(value * 100) / 100 };
  }, [lots, inwardItems]);

  // Party-wise stock breakdown inside the currently selected warehouse (or across all warehouses)
  const partyBreakdown = useMemo(() => {
    const filteredLots = lots.filter((l) =>
      selectedWarehouseId ? l.warehouseId === selectedWarehouseId : true
    );
    const map = new Map<
      string,
      { partyId: string; partyName: string; qty: number; value: number; containers: Set<string> }
    >();
    for (const l of filteredLots) {
      if (l.availableQty <= 0) continue;
      const partyName = parties.find((p) => p.id === l.partyId)?.name ?? 'Unknown Party';
      const cur = map.get(l.partyId) ?? {
        partyId: l.partyId,
        partyName,
        qty: 0,
        value: 0,
        containers: new Set<string>(),
      };
      cur.qty += l.availableQty;
      cur.value += getLotValuation(l, inwardItems).stockValue;
      cur.containers.add(l.containerNumber);
      map.set(l.partyId, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [lots, parties, selectedWarehouseId, inwardItems]);

  // Item-wise stock breakdown inside currently selected warehouse & party
  const itemBreakdown = useMemo(() => {
    const filteredLots = lots
      .filter((l) => (selectedWarehouseId ? l.warehouseId === selectedWarehouseId : true))
      .filter((l) => (selectedPartyId ? l.partyId === selectedPartyId : true));
    const map = new Map<string, { itemName: string; qty: number; value: number; unit: string }>();
    for (const l of filteredLots) {
      if (l.availableQty <= 0) continue;
      const key = l.itemName.trim().toLowerCase();
      const cur = map.get(key) ?? { itemName: l.itemName, qty: 0, value: 0, unit: l.unit };
      cur.qty += l.availableQty;
      cur.value += getLotValuation(l, inwardItems).stockValue;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [lots, selectedWarehouseId, selectedPartyId, inwardItems]);

  const tabs: { key: WarehouseHubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'stock', label: t('stock', 'title'), icon: Boxes },
    { key: 'setup', label: 'Warehouses & Locations', icon: Warehouse },
    { key: 'transfers', label: t('nav', 'transfers'), icon: ArrowLeftRight },
    { key: 'adjustments', label: t('nav', 'adjustments'), icon: RotateCcw },
    { key: 'barcodes', label: t('nav', 'barcodes'), icon: QrCode },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={t('nav', 'warehouses')} subtitle={t('stock', 'subtitle')} />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          return (
            <button
              key={tb.key}
              type="button"
              onClick={() => setTab(tb.key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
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

      {tab === 'stock' && (
        <div className="space-y-4">
          {/* Interactive Godown / Warehouse Cards with Total Stock & Value */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setSelectedWarehouseId('');
                setSelectedPartyId('');
                setSelectedItemName('');
              }}
              className={`hover-lift rounded-xl border p-4 text-start transition-colors ${
                selectedWarehouseId === ''
                  ? 'border-[#0f1e36] bg-gradient-to-br from-[#0f1e36] to-indigo-900 text-white shadow-md'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
              }`}
            >
              <div className="text-[11px] opacity-80">All Warehouses ({warehouses.length})</div>
              <div className="mt-1 text-xl font-bold tabular-nums">{formatNumber(companyTotals.qty)}</div>
              <div
                className={`mt-1 text-xs font-semibold tabular-nums ${
                  selectedWarehouseId === '' ? 'text-emerald-300' : 'text-emerald-700'
                }`}
              >
                {formatCurrency(companyTotals.value, currency)}
              </div>
              <div className="mt-0.5 text-[10px] opacity-75">Total Remaining Stock & Value</div>
            </button>

            {warehouses.map((wh) => {
              const whLots = lots.filter((l) => l.warehouseId === wh.id && l.availableQty > 0);
              const whQty = whLots.reduce((s, l) => s + l.availableQty, 0);
              const whValue = Math.round(
                whLots.reduce((s, l) => s + getLotValuation(l, inwardItems).stockValue, 0) * 100
              ) / 100;
              const whParties = new Set(whLots.map((l) => l.partyId)).size;
              const active = selectedWarehouseId === wh.id;
              return (
                <button
                  key={wh.id}
                  type="button"
                  onClick={() => {
                    setSelectedWarehouseId(active ? '' : wh.id);
                    setSelectedPartyId('');
                    setSelectedItemName('');
                  }}
                  className={`hover-lift rounded-xl border p-4 text-start transition-colors ${
                    active
                      ? 'border-[#0f1e36] bg-gradient-to-br from-[#0f1e36] to-indigo-900 text-white shadow-md'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-semibold">{wh.code}</span>
                    <span className="opacity-80">{whParties} Parties</span>
                  </div>
                  <div className="mt-1 truncate text-sm font-semibold">{wh.name}</div>
                  <div className="mt-1 text-lg font-bold tabular-nums">{formatNumber(whQty)}</div>
                  <div
                    className={`text-xs font-semibold tabular-nums ${
                      active ? 'text-emerald-300' : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(whValue, currency)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Party-wise Stock Breakdown */}
          <Card
            title={
              selectedWarehouseId
                ? `Party-wise Stock in ${warehouses.find((w) => w.id === selectedWarehouseId)?.name ?? 'Warehouse'}`
                : 'Party-wise Stock Across All Warehouses'
            }
            headerAction={
              selectedPartyId && (
                <button
                  type="button"
                  onClick={() => setSelectedPartyId('')}
                  className="text-xs font-medium text-[#1e3a5f] hover:underline"
                >
                  Clear Party Filter
                </button>
              )
            }
          >
            {partyBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400">No available stock in the selected warehouse.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {partyBreakdown.map((pb) => {
                  const isSelected = selectedPartyId === pb.partyId;
                  return (
                    <button
                      key={pb.partyId}
                      type="button"
                      onClick={() => setSelectedPartyId(isSelected ? '' : pb.partyId)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                        isSelected
                          ? 'border-[#0f1e36] bg-[#0f1e36] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5 opacity-75" />
                      <span className="font-semibold">{pb.partyName}</span>
                      <span className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums">
                        {formatNumber(pb.qty)}
                      </span>
                      <span className={`text-[11px] font-medium tabular-nums ${isSelected ? 'text-emerald-300' : 'text-emerald-700'}`}>
                        {formatCurrency(pb.value, currency)}
                      </span>
                      <span className="text-[10px] opacity-75">({pb.containers.size} cnt)</span>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Item-wise Stock Breakdown */}
          <Card
            title="Item-wise Stock Breakdown (Click any item to track qty & value)"
            headerAction={
              selectedItemName && (
                <button
                  type="button"
                  onClick={() => setSelectedItemName('')}
                  className="text-xs font-medium text-indigo-700 hover:underline"
                >
                  Clear Item Filter
                </button>
              )
            }
          >
            {itemBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400">No items available for the current filter.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {itemBreakdown.map((ib) => {
                  const isSelected = selectedItemName.toLowerCase() === ib.itemName.toLowerCase();
                  return (
                    <button
                      key={ib.itemName}
                      type="button"
                      onClick={() => setSelectedItemName(isSelected ? '' : ib.itemName)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                        isSelected
                          ? 'border-indigo-700 bg-indigo-700 text-white shadow-xs'
                          : 'border-indigo-200/80 bg-indigo-50/50 text-slate-800 hover:bg-indigo-100/70'
                      }`}
                    >
                      <Package className="h-3.5 w-3.5 opacity-80" />
                      <span className="font-semibold">{ib.itemName}</span>
                      <span className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums">
                        {formatNumber(ib.qty)} {ib.unit}
                      </span>
                      <span className={`text-[11px] font-semibold tabular-nums ${isSelected ? 'text-emerald-200' : 'text-emerald-700'}`}>
                        {formatCurrency(ib.value, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <StockModule
            embedded
            controlledWarehouseId={selectedWarehouseId}
            onControlledWarehouseChange={setSelectedWarehouseId}
            controlledPartyId={selectedPartyId}
            onControlledPartyChange={setSelectedPartyId}
            controlledItemName={selectedItemName}
            onControlledItemChange={setSelectedItemName}
            onQuickDispatch={onQuickDispatch}
          />
        </div>
      )}

      {tab === 'setup' && <WarehousesModule />}
      {tab === 'transfers' && <TransfersModule />}
      {tab === 'adjustments' && <AdjustmentsModule />}
      {tab === 'barcodes' && <BarcodesModule onQuickDispatch={onQuickDispatch} />}
    </div>
  );
};

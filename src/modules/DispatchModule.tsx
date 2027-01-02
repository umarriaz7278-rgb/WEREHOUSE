import React, { useEffect, useState } from 'react';
import { Eye, FileDown, Plus, Printer, Trash2 } from 'lucide-react';
import { Card, Modal, PageHeader, SearchableSelect, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { exportReceiptPdf } from '../services/exportService';
import { createDispatchReceipt, type DispatchExpenseDraft } from '../services/wmsStore';
import type { DispatchReceipt } from '../types/wms';
import { formatCurrency, formatDate, formatNumber, nowIsoDateTimeLocal } from '../utils/formatters';

export const DispatchModule: React.FC<{ preselectedInwardId?: string | null; clearPreselected?: () => void }> = ({
  preselectedInwardId,
  clearPreselected,
}) => {
  const { db, setDb, activeCompany, currentUser, t, notify } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const parties = db.parties.filter((p) => p.companyId === cid);
  const warehouses = db.warehouses.filter((w) => w.companyId === cid);
  const inwardsWithStock = db.inwardReceipts.filter(
    (r) =>
      r.companyId === cid &&
      r.status === 'approved' &&
      db.stockLots.some((l) => l.inwardReceiptId === r.id && l.availableQty > 0)
  );
  const expCats = activeCompany?.categories.outwardExpenseCategories ?? [
    'Loading Charges',
    'Labour Charges',
    'Forklift Charges',
    'Vehicle Handling',
    'Other Charges',
  ];

  const [modalOpen, setModalOpen] = useState(false);
  const [viewDispatch, setViewDispatch] = useState<DispatchReceipt | null>(null);
  const [search, setSearch] = useState('');

  const [dispatchedAt, setDispatchedAt] = useState(nowIsoDateTimeLocal());
  const [selectedInwardId, setSelectedInwardId] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('');
  const [destinationCompany, setDestinationCompany] = useState('');
  const [remarks, setRemarks] = useState('');
  const [lotQtys, setLotQtys] = useState<Record<string, number>>({});
  const [expenses, setExpenses] = useState<DispatchExpenseDraft[]>([]);

  const openNewDispatch = (inwardId?: string) => {
    const targetId = inwardId || inwardsWithStock[0]?.id || '';
    setDispatchedAt(nowIsoDateTimeLocal());
    setSelectedInwardId(targetId);
    setVehicleNumber('');
    setDriverName('');
    setDriverMobile('');
    setDestinationCompany('');
    setRemarks('');
    setLotQtys({});
    setExpenses([
      {
        expenseName: expCats[0] ?? 'Loading Charges',
        category: expCats[0] ?? 'Loading Charges',
        amount: 0,
        description: '',
        billableToParty: true,
      },
    ]);
    setModalOpen(true);
  };

  useEffect(() => {
    if (preselectedInwardId) {
      openNewDispatch(preselectedInwardId);
      clearPreselected?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedInwardId]);

  const selectedInward = db.inwardReceipts.find((r) => r.id === selectedInwardId);
  const availableLots = db.stockLots.filter(
    (l) => l.companyId === cid && l.inwardReceiptId === selectedInwardId && l.availableQty > 0
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !currentUser || !selectedInward) return;
    try {
      const items = availableLots
        .map((l) => ({ stockLotId: l.id, dispatchQty: Number(lotQtys[l.id] || 0) }))
        .filter((x) => x.dispatchQty > 0);

      const { db: next, receipt } = createDispatchReceipt(db, currentUser, activeCompany, {
        dispatchedAt,
        partyId: selectedInward.partyId,
        inwardReceiptId: selectedInward.id,
        warehouseId: availableLots[0]?.warehouseId ?? selectedInward.primaryWarehouseId,
        vehicleNumber,
        driverName,
        driverMobile,
        destinationCompany,
        remarks,
        items,
        expenses,
      });
      setDb(next);
      setModalOpen(false);
      setViewDispatch(receipt);
      notify('success', `Dispatch receipt ${receipt.receiptNumber} saved & stock deducted.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create dispatch');
    }
  };

  const dispatches = db.dispatchReceipts
    .filter((d) => d.companyId === cid)
    .filter((d) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const partyName = parties.find((p) => p.id === d.partyId)?.name.toLowerCase() ?? '';
      return (
        d.receiptNumber.toLowerCase().includes(q) ||
        d.containerNumber.toLowerCase().includes(q) ||
        d.vehicleNumber.toLowerCase().includes(q) ||
        partyName.includes(q) ||
        (d.destinationCompany ?? '').toLowerCase().includes(q)
      );
    });

  const handleDownloadPdf = (d: DispatchReceipt) => {
    const party = parties.find((p) => p.id === d.partyId);
    const items = db.dispatchItems.filter((i) => i.dispatchReceiptId === d.id);
    const exps = db.dispatchExpenses.filter((e) => e.dispatchReceiptId === d.id);
    const origInward = db.inwardReceipts.find((r) => r.id === d.inwardReceiptId);
    const supplier = origInward?.supplierId ? db.suppliers.find((s) => s.id === origInward.supplierId) : undefined;

    exportReceiptPdf({
      company: activeCompany,
      docTitle: 'GOODS DISPATCH RECEIPT',
      receiptNumber: d.receiptNumber,
      dateStr: formatDate(d.dispatchedAt, activeCompany?.dateFormat, true),
      partyHeader: {
        partyName: party?.name ?? '—',
        partyCode: party?.partyCode,
        partyPhone: party?.mobile,
        supplierName: supplier?.name,
      },
      metaFields: [
        { label: 'Inward Ref', value: d.inwardReceiptNumber },
        { label: 'Container #', value: d.containerNumber },
        { label: 'Vehicle #', value: d.vehicleNumber },
        { label: 'Driver', value: `${d.driverName || '—'} (${d.driverMobile || '—'})` },
        { label: 'Dispatched To', value: d.destinationCompany || '—' },
        { label: 'Warehouse', value: warehouses.find((w) => w.id === d.warehouseId)?.name ?? '—' },
        { label: 'Total Qty', value: formatNumber(d.totalDispatchedQty) },
      ],
      itemColumns: [
        { header: 'Code', key: 'code' },
        { header: 'Item Name', key: 'name' },
        { header: 'Dispatched Qty', key: 'qty' },
        { header: 'Remaining Stock', key: 'rem' },
        { header: 'Unit', key: 'unit' },
      ],
      itemRows: items.map((i) => ({
        code: i.itemCode,
        name: i.itemName,
        qty: formatNumber(i.dispatchQty),
        rem: formatNumber(i.remainingAfterDispatch),
        unit: i.unit,
      })),
      expenseRows: exps.map((e) => ({
        name: e.expenseName,
        category: e.category,
        note: e.description || e.relatedItemName || '',
        amount: formatCurrency(e.amount, currency),
      })),
      summaryLines: [
        { label: 'Total Dispatched Quantity', value: formatNumber(d.totalDispatchedQty) },
        { label: 'Total Loading Expenses', value: formatCurrency(d.totalExpenses, currency) },
      ],
      remarks: d.remarks,
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('dispatch', 'title')}
        subtitle={t('dispatch', 'subtitle')}
        actions={
          <button
            type="button"
            onClick={() => openNewDispatch()}
            disabled={inwardsWithStock.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('dispatch', 'newDispatch')}
          </button>
        }
      />

      <Card>
        <div className="mb-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dispatch #, container #, vehicle #, party, company..."
            className="h-8 w-full max-w-sm rounded-md border border-slate-200 px-3 text-xs outline-none focus:border-[#0f1e36]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('dispatch', 'receiptNumber')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('app', 'date')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'party')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('dispatch', 'destinationCompany')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('stock', 'inwardRef')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('stock', 'container')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'vehicleNumber')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('dispatch', 'totalDispatched')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('dispatch', 'totalExpenses')}</th>
                <th className="px-3 py-2 text-center font-medium">{t('app', 'status')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('app', 'actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dispatches.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                dispatches.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-mono text-[11px] font-semibold text-[#0f1e36]">{d.receiptNumber}</td>
                    <td className="px-3 py-2 text-slate-600">{formatDate(d.dispatchedAt, activeCompany?.dateFormat, true)}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{parties.find((p) => p.id === d.partyId)?.name ?? '—'}</td>
                    <td className="px-3 py-2 font-medium text-indigo-700">{d.destinationCompany || '—'}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-600">{d.inwardReceiptNumber}</td>
                    <td className="px-3 py-2 font-mono text-slate-700">{d.containerNumber}</td>
                    <td className="px-3 py-2 font-mono text-slate-600">{d.vehicleNumber}</td>
                    <td className="px-3 py-2 text-end font-semibold tabular-nums">{formatNumber(d.totalDispatchedQty)}</td>
                    <td className="px-3 py-2 text-end font-semibold tabular-nums">{formatCurrency(d.totalExpenses, currency)}</td>
                    <td className="px-3 py-2 text-center"><StatusBadge status={d.status} /></td>
                    <td className="px-3 py-2 text-end">
                      <div className="inline-flex gap-1">
                        <button type="button" onClick={() => setViewDispatch(d)} className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDownloadPdf(d)} className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100">
                          <FileDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={t('dispatch', 'newDispatch')} size="xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('dispatch', 'dispatchedAt')} *</label>
              <input type="datetime-local" required value={dispatchedAt} onChange={(e) => setDispatchedAt(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('dispatch', 'selectInward')} *</label>
              <SearchableSelect
                options={inwardsWithStock.map((r) => ({
                  value: r.id,
                  label: `${r.receiptNumber} — Container ${r.containerNumber}`,
                  sublabel: parties.find((p) => p.id === r.partyId)?.name,
                }))}
                value={selectedInwardId}
                onChange={(val) => {
                  setSelectedInwardId(val);
                  setLotQtys({});
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'vehicleNumber')} *</label>
              <input type="text" required value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs uppercase outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'driverName')}</label>
              <input type="text" value={driverName} onChange={(e) => setDriverName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'driverMobile')}</label>
              <input type="text" value={driverMobile} onChange={(e) => setDriverMobile(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-indigo-700">{t('dispatch', 'destinationCompany')}</label>
              <input
                type="text"
                value={destinationCompany}
                onChange={(e) => setDestinationCompany(e.target.value)}
                placeholder={t('dispatch', 'destinationPlaceholder')}
                className="h-9 w-full rounded-md border border-indigo-200 bg-indigo-50/30 px-3 text-xs outline-none focus:border-indigo-600 focus:bg-white"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-3">
            <h4 className="mb-2 text-xs font-semibold text-slate-800">Available Items in Container</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-2.5 py-1.5 text-start">Item</th>
                    <th className="px-2.5 py-1.5 text-start">Warehouse</th>
                    <th className="px-2.5 py-1.5 text-end">{t('dispatch', 'availableStock')}</th>
                    <th className="px-2.5 py-1.5 text-end">{t('dispatch', 'dispatchQty')}</th>
                    <th className="px-2.5 py-1.5 text-end">{t('dispatch', 'remainingAfter')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {availableLots.map((lot) => {
                    const dQty = Number(lotQtys[lot.id] || 0);
                    const rem = lot.availableQty - dQty;
                    const whName = warehouses.find((w) => w.id === lot.warehouseId)?.name ?? '';
                    return (
                      <tr key={lot.id}>
                        <td className="px-2.5 py-1.5 font-medium">{lot.itemCode} — {lot.itemName}</td>
                        <td className="px-2.5 py-1.5 text-slate-600">{whName}</td>
                        <td className="px-2.5 py-1.5 text-end font-semibold tabular-nums">{lot.availableQty} {lot.unit}</td>
                        <td className="px-2.5 py-1.5 text-end">
                          <input
                            type="number"
                            min="0"
                            max={lot.availableQty}
                            step="any"
                            value={lotQtys[lot.id] ?? ''}
                            onChange={(e) => setLotQtys((p) => ({ ...p, [lot.id]: Number(e.target.value) }))}
                            className="h-7 w-24 rounded border border-slate-300 px-2 text-end text-xs outline-none focus:border-[#0f1e36]"
                          />
                        </td>
                        <td className={`px-2.5 py-1.5 text-end font-semibold tabular-nums ${rem < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {rem} {lot.unit}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Outward Loading Expenses */}
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-800">{t('dispatch', 'outwardExpenses')}</h4>
              <button
                type="button"
                onClick={() =>
                  setExpenses((p) => [
                    ...p,
                    { expenseName: '', category: expCats[0] ?? 'Loading Charges', amount: 0, description: '', billableToParty: true },
                  ])
                }
                className="inline-flex items-center gap-1 rounded bg-[#1e3a5f] px-2.5 py-1 text-[11px] font-medium text-white"
              >
                <Plus className="h-3 w-3" /> {t('app', 'addRow')}
              </button>
            </div>
            <div className="space-y-2">
              {expenses.map((exp, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 rounded bg-slate-50 p-2 sm:grid-cols-12">
                  <input
                    type="text"
                    placeholder={t('inward', 'expenseName')}
                    value={exp.expenseName}
                    onChange={(e) =>
                      setExpenses((p) => p.map((x, i) => (i === idx ? { ...x, expenseName: e.target.value } : x)))
                    }
                    className="h-8 rounded border border-slate-300 bg-white px-2 text-xs sm:col-span-4"
                  />
                  <select
                    value={exp.category}
                    onChange={(e) =>
                      setExpenses((p) => p.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)))
                    }
                    className="h-8 rounded border border-slate-300 bg-white px-2 text-xs sm:col-span-3"
                  >
                    {expCats.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={t('app', 'amount')}
                    value={exp.amount}
                    onChange={(e) =>
                      setExpenses((p) => p.map((x, i) => (i === idx ? { ...x, amount: Number(e.target.value) } : x)))
                    }
                    className="h-8 rounded border border-slate-300 bg-white px-2 text-xs sm:col-span-2"
                  />
                  <input
                    type="text"
                    placeholder={t('app', 'description')}
                    value={exp.description}
                    onChange={(e) =>
                      setExpenses((p) => p.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                    }
                    className="h-8 rounded border border-slate-300 bg-white px-2 text-xs sm:col-span-2"
                  />
                  <button
                    type="button"
                    onClick={() => setExpenses((p) => p.filter((_, i) => i !== idx))}
                    className="flex h-8 items-center justify-center rounded border border-slate-200 bg-white text-rose-600 sm:col-span-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'remarks')}</label>
            <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-semibold text-white">{t('dispatch', 'saveDispatch')}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(viewDispatch)} onClose={() => setViewDispatch(null)} title={viewDispatch ? `${viewDispatch.receiptNumber} — ${viewDispatch.containerNumber}` : ''}>
        {viewDispatch && (() => {
          const dParty = parties.find((p) => p.id === viewDispatch.partyId);
          const compInitials = (activeCompany?.name || 'VW')
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? '')
            .join('') || 'VW';
          return (
          <div className="space-y-4 text-xs">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-col justify-between gap-3 bg-[#0f1e36] p-4 text-white sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  {activeCompany?.logoDataUrl ? (
                    <img
                      src={activeCompany.logoDataUrl}
                      alt="Logo"
                      className="h-12 w-12 rounded-lg bg-white object-contain p-1"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-base font-bold text-white">
                      {compInitials}
                    </div>
                  )}
                  <div>
                    <div className="text-base font-bold tracking-tight text-white">{activeCompany?.name || 'VaultWMS'}</div>
                    <div className="text-[11px] text-slate-300">
                      {[activeCompany?.address, activeCompany?.city, activeCompany?.country].filter(Boolean).join(', ')}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {[activeCompany?.phone, activeCompany?.email].filter(Boolean).join(' • ')}
                    </div>
                  </div>
                </div>
                <div className="sm:text-end">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                    Goods Dispatch Receipt
                  </div>
                  <div className="font-mono text-sm font-bold text-white">{viewDispatch.receiptNumber}</div>
                  <div className="text-[11px] text-slate-300">
                    {formatDate(viewDispatch.dispatchedAt, activeCompany?.dateFormat, true)}
                  </div>
                </div>
              </div>
              <div className="flex h-1 w-full">
                <div className="w-[55%] bg-emerald-500" />
                <div className="w-[45%] bg-indigo-600" />
              </div>
              <div className="grid grid-cols-1 gap-3 border-b border-indigo-100 bg-indigo-50/60 px-4 py-2.5 sm:grid-cols-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">Party / Goods Owner</div>
                  <div className="text-sm font-bold text-slate-900">
                    {dParty?.name ?? '—'} {dParty?.partyCode ? `(${dParty.partyCode})` : ''}
                  </div>
                  {dParty?.mobile && <div className="text-[11px] text-slate-600">Phone: {dParty.mobile}</div>}
                </div>
                {viewDispatch.destinationCompany && (
                  <div className="sm:border-s sm:border-indigo-200 sm:ps-3">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-teal-700">{t('dispatch', 'destinationCompany')}</div>
                    <div className="text-sm font-bold text-slate-900">{viewDispatch.destinationCompany}</div>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 sm:grid-cols-3">
                <div><span className="text-slate-500">Inward Ref:</span> <strong>{viewDispatch.inwardReceiptNumber}</strong></div>
                <div><span className="text-slate-500">Container:</span> <strong>{viewDispatch.containerNumber}</strong></div>
                <div><span className="text-slate-500">Vehicle:</span> <strong>{viewDispatch.vehicleNumber}</strong></div>
                <div><span className="text-slate-500">Dispatched Qty:</span> <strong>{formatNumber(viewDispatch.totalDispatchedQty)}</strong></div>
                <div><span className="text-slate-500">Loading Exp:</span> <strong>{formatCurrency(viewDispatch.totalExpenses, currency)}</strong></div>
              </div>
            </div>
            <table className="w-full border border-slate-200 text-start">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-2.5 py-1.5 text-start">Item</th>
                  <th className="px-2.5 py-1.5 text-end">Dispatched</th>
                  <th className="px-2.5 py-1.5 text-end">Remaining Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.dispatchItems
                  .filter((i) => i.dispatchReceiptId === viewDispatch.id)
                  .map((i) => (
                    <tr key={i.id}>
                      <td className="px-2.5 py-1.5 font-medium">{i.itemCode} — {i.itemName}</td>
                      <td className="px-2.5 py-1.5 text-end tabular-nums">{i.dispatchQty} {i.unit}</td>
                      <td className="px-2.5 py-1.5 text-end tabular-nums text-emerald-700">{i.remainingAfterDispatch} {i.unit}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <div className="no-print flex justify-end gap-2">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700">
                <Printer className="h-3.5 w-3.5" /> {t('app', 'print')}
              </button>
              <button type="button" onClick={() => handleDownloadPdf(viewDispatch)} className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3 py-1.5 text-xs font-medium text-white">
                <FileDown className="h-3.5 w-3.5" /> {t('app', 'exportPdf')}
              </button>
            </div>
          </div>
          );
        })()}
      </Modal>
    </div>
  );
};

import React, { useState } from 'react';
import { Eye, FileDown, Plus, Printer, Trash2 } from 'lucide-react';
import { Card, Modal, PageHeader, SearchableSelect, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { exportReceiptPdf } from '../services/exportService';
import { createInwardReceipt, type InwardExpenseDraft, type InwardItemDraft } from '../services/wmsStore';
import type { InwardReceipt, ModuleKey } from '../types/wms';
import { formatCurrency, formatDate, formatNumber, nowIsoDateTimeLocal } from '../utils/formatters';

export const InwardModule: React.FC<{
  onNavigate?: (m: ModuleKey, subTab?: string) => void;
}> = ({ onNavigate }) => {
  const { db, setDb, activeCompany, currentUser, t, notify } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const parties = db.parties.filter((p) => p.companyId === cid && p.status === 'active');
  const suppliers = db.suppliers.filter((s) => s.companyId === cid && s.status === 'active');
  const warehouses = db.warehouses.filter((w) => w.companyId === cid && w.status === 'active');
  const locations = db.warehouseLocations.filter((l) => l.companyId === cid && l.status === 'active');
  const units = activeCompany?.categories.units ?? ['Carton', 'Box', 'Piece', 'Pallet', 'Kg', 'Ton'];
  const expCats = activeCompany?.categories.inwardExpenseCategories ?? ['Unloading Charges', 'Labour Charges', 'Forklift Charges', 'Other Charges'];

  const [modalOpen, setModalOpen] = useState(false);
  const [viewReceipt, setViewReceipt] = useState<InwardReceipt | null>(null);
  const [search, setSearch] = useState('');

  // Form state
  const [receivedAt, setReceivedAt] = useState(nowIsoDateTimeLocal());
  const [partyId, setPartyId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [containerNumber, setContainerNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('');
  const [transportCompany, setTransportCompany] = useState('');
  const [primaryWarehouseId, setPrimaryWarehouseId] = useState('');
  const [overallContainerCharge, setOverallContainerCharge] = useState('0');
  const [remarks, setRemarks] = useState('');

  const [items, setItems] = useState<InwardItemDraft[]>([]);
  const [expenses, setExpenses] = useState<InwardExpenseDraft[]>([]);

  const openNewModal = () => {
    const defaultWh = warehouses[0]?.id ?? '';
    setReceivedAt(nowIsoDateTimeLocal());
    setPartyId(parties[0]?.id ?? '');
    setSupplierId('');
    setVehicleNumber('');
    setContainerNumber('');
    setDriverName('');
    setDriverMobile('');
    setTransportCompany('');
    setPrimaryWarehouseId(defaultWh);
    setOverallContainerCharge('0');
    setRemarks('');
    setItems([
      {
        itemName: '',
        itemCode: '',
        description: '',
        quantity: 1,
        unit: units[0] ?? 'Carton',
        warehouseId: defaultWh,
        locationId: '',
        chargeType: 'per_unit',
        referenceRate: 0,
      },
    ]);
    setExpenses([
      {
        expenseName: expCats[0] ?? 'Unloading Charges',
        category: expCats[0] ?? 'Unloading Charges',
        amount: 0,
        description: '',
        allocationMethod: 'overall',
        billableToParty: true,
      },
    ]);
    setModalOpen(true);
  };

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        itemName: '',
        itemCode: '',
        description: '',
        quantity: 1,
        unit: units[0] ?? 'Carton',
        warehouseId: primaryWarehouseId || warehouses[0]?.id || '',
        locationId: '',
        chargeType: 'per_unit',
        referenceRate: 0,
      },
    ]);
  };

  const addExpenseRow = () => {
    setExpenses((prev) => [
      ...prev,
      {
        expenseName: '',
        category: expCats[0] ?? 'Unloading Charges',
        amount: 0,
        description: '',
        allocationMethod: 'overall',
        billableToParty: true,
      },
    ]);
  };

  const getItemLineTotal = (item: InwardItemDraft) => {
    const qty = Number(item.quantity) || 0;
    const rate = Number(item.referenceRate) || 0;
    return item.chargeType === 'fixed' ? rate : qty * rate;
  };

  const totalQty = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  const itemsServiceTotal = items.reduce((s, i) => s + getItemLineTotal(i), 0);
  const containerChargeNum = Math.max(0, Number(overallContainerCharge) || 0);
  const totalServiceCharges = itemsServiceTotal + containerChargeNum;
  const totalExpenses = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const billableExpenses = expenses
    .filter((e) => e.billableToParty)
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const totalPartyBill = totalServiceCharges + billableExpenses;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !currentUser) return;
    try {
      const { db: next, receipt } = createInwardReceipt(db, currentUser, activeCompany, {
        receivedAt,
        partyId,
        supplierId: supplierId || undefined,
        vehicleNumber,
        containerNumber,
        driverName,
        driverMobile,
        transportCompany,
        primaryWarehouseId,
        remarks,
        overallContainerCharge: containerChargeNum,
        items,
        expenses,
      });
      setDb(next);
      setModalOpen(false);
      setViewReceipt(receipt);
      notify(
        'success',
        `Inward receipt ${receipt.receiptNumber} saved. Total Party Bill: ${formatCurrency(
          receipt.totalPartyBill ?? receipt.totalExpenses,
          currency
        )}`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create inward receipt');
    }
  };

  const receipts = db.inwardReceipts
    .filter((r) => r.companyId === cid)
    .filter((r) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const pName = db.parties.find((p) => p.id === r.partyId)?.name.toLowerCase() ?? '';
      return (
        r.receiptNumber.toLowerCase().includes(q) ||
        r.containerNumber.toLowerCase().includes(q) ||
        r.vehicleNumber.toLowerCase().includes(q) ||
        pName.includes(q)
      );
    });

  const handleDownloadPdf = (r: InwardReceipt) => {
    const party = db.parties.find((p) => p.id === r.partyId);
    const supplier = r.supplierId ? db.suppliers.find((s) => s.id === r.supplierId) : undefined;
    const rItems = db.inwardItems.filter((i) => i.inwardReceiptId === r.id);
    const rExpenses = db.inwardExpenses.filter((e) => e.inwardReceiptId === r.id);

    exportReceiptPdf({
      company: activeCompany,
      docTitle: 'CONTAINER INWARD RECEIPT',
      receiptNumber: r.receiptNumber,
      dateStr: formatDate(r.receivedAt, activeCompany?.dateFormat, true),
      partyHeader: {
        partyName: party?.name ?? '—',
        partyCode: party?.partyCode,
        partyPhone: party?.mobile,
        supplierName: supplier?.name,
      },
      metaFields: [
        { label: 'Container #', value: r.containerNumber },
        { label: 'Vehicle #', value: r.vehicleNumber },
        { label: 'Driver', value: `${r.driverName || '—'} (${r.driverMobile || '—'})` },
        { label: 'Transport', value: r.transportCompany || '—' },
        { label: 'Warehouse', value: db.warehouses.find((w) => w.id === r.primaryWarehouseId)?.name ?? '—' },
        { label: 'Total Qty', value: formatNumber(r.totalQuantity) },
      ],
      itemColumns: [
        { header: 'Code', key: 'code' },
        { header: 'Item Name', key: 'name' },
        { header: 'Warehouse / Loc', key: 'wh' },
        { header: 'Qty', key: 'qty' },
        { header: 'Rate', key: 'rate' },
        { header: 'Item Charge', key: 'charge' },
        { header: 'Alloc. Exp', key: 'exp' },
      ],
      itemRows: rItems.map((i) => {
        const wh = db.warehouses.find((w) => w.id === i.warehouseId)?.name ?? '';
        const loc = db.warehouseLocations.find((l) => l.id === i.locationId)?.code ?? '';
        return {
          code: i.itemCode,
          name: i.itemName,
          wh: loc ? `${wh} (${loc})` : wh,
          qty: `${formatNumber(i.quantity)} ${i.unit}`,
          rate: `${formatCurrency(i.referenceRate || 0, currency)} ${i.chargeType === 'fixed' ? '(Fix)' : '/u'}`,
          charge: formatCurrency(i.serviceCharge ?? 0, currency),
          exp: formatCurrency(i.allocatedExpense, currency),
        };
      }),
      expenseRows: rExpenses.map((e) => ({
        name: e.expenseName,
        category: e.category,
        note: `${e.allocationMethod.replace('_', ' ')}${e.billableToParty ? ' [Billed]' : ' [Internal]'}${e.description ? ' - ' + e.description : ''}`,
        amount: formatCurrency(e.amount, currency),
      })),
      summaryLines: [
        { label: 'Total Quantity Received', value: formatNumber(r.totalQuantity) },
        ...(r.overallContainerCharge
          ? [{ label: 'Overall Container Charge', value: formatCurrency(r.overallContainerCharge, currency) }]
          : []),
        { label: 'Total Item / Container Charges', value: formatCurrency(r.totalServiceCharges ?? 0, currency) },
        { label: 'Total Inward Expenses', value: formatCurrency(r.totalExpenses, currency) },
        { label: 'Grand Total Party Bill', value: formatCurrency(r.totalPartyBill ?? r.totalExpenses, currency) },
      ],
      remarks: r.remarks,
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('inward', 'title')}
        subtitle={t('inward', 'subtitle')}
        actions={
          <button
            type="button"
            onClick={openNewModal}
            disabled={parties.length === 0 || warehouses.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('inward', 'newReceipt')}
          </button>
        }
      />

      {(parties.length === 0 || warehouses.length === 0) && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <strong>Setup required:</strong>{' '}
            {warehouses.length === 0 && parties.length === 0
              ? 'Create at least one active Warehouse and one active Party before recording a Container Inward receipt.'
              : warehouses.length === 0
              ? 'Create at least one active Warehouse before recording a Container Inward receipt.'
              : 'Create at least one active Party before recording a Container Inward receipt.'}
          </div>
          {onNavigate && (
            <div className="flex flex-wrap gap-2">
              {warehouses.length === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('warehouses', 'setup')}
                  className="rounded-md bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                >
                  + Add Warehouse
                </button>
              )}
              {parties.length === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('parties', 'parties')}
                  className="rounded-md bg-[#0f1e36] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#172d4f]"
                >
                  + Add Party
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search receipt #, container #, vehicle #, party..."
            className="h-8 w-full max-w-sm rounded-md border border-slate-200 px-3 text-xs outline-none focus:border-[#0f1e36]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'receiptNumber')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('app', 'date')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'party')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'containerNumber')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'vehicleNumber')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('inward', 'totalQty')}</th>
                <th className="px-3 py-2 text-end font-medium">Charges</th>
                <th className="px-3 py-2 text-end font-medium">{t('inward', 'totalExpenses')}</th>
                <th className="px-3 py-2 text-end font-medium">Total Party Bill</th>
                <th className="px-3 py-2 text-center font-medium">{t('app', 'status')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('app', 'actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receipts.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                receipts.map((r) => {
                  const partyName = db.parties.find((p) => p.id === r.partyId)?.name ?? '—';
                  const partyBill = r.totalPartyBill ?? (r.totalServiceCharges ?? 0) + r.totalExpenses;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono text-[11px] font-semibold text-[#0f1e36]">{r.receiptNumber}</td>
                      <td className="px-3 py-2 text-slate-600">{formatDate(r.receivedAt, activeCompany?.dateFormat, true)}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">{partyName}</td>
                      <td className="px-3 py-2 font-mono text-slate-700">{r.containerNumber}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">{r.vehicleNumber}</td>
                      <td className="px-3 py-2 text-end font-semibold tabular-nums">{formatNumber(r.totalQuantity)}</td>
                      <td className="px-3 py-2 text-end tabular-nums text-indigo-700">
                        {formatCurrency(r.totalServiceCharges ?? 0, currency)}
                      </td>
                      <td className="px-3 py-2 text-end tabular-nums text-slate-700">
                        {formatCurrency(r.totalExpenses, currency)}
                      </td>
                      <td className="px-3 py-2 text-end font-bold tabular-nums text-emerald-700">
                        {formatCurrency(partyBill, currency)}
                      </td>
                      <td className="px-3 py-2 text-center"><StatusBadge status={r.status} /></td>
                      <td className="px-3 py-2 text-end">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => setViewReceipt(r)}
                            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                            title={t('app', 'view')}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(r)}
                            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                            title={t('app', 'exportPdf')}
                          >
                            <FileDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* New Inward Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={t('inward', 'newReceipt')} size="xl">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'receivedAt')} *</label>
              <input type="datetime-local" required value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'party')} *</label>
              <SearchableSelect
                options={parties.map((p) => ({ value: p.id, label: p.name, sublabel: `${p.partyCode} • ${p.mobile}` }))}
                value={partyId}
                onChange={setPartyId}
                placeholder="Select Party"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'supplier')}</label>
              <SearchableSelect
                options={[{ value: '', label: '— None —' }, ...suppliers.map((s) => ({ value: s.id, label: s.name, sublabel: s.supplierCode }))]}
                value={supplierId}
                onChange={setSupplierId}
                placeholder="Optional Supplier"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'containerNumber')} *</label>
              <input type="text" required placeholder="ABC-123" value={containerNumber} onChange={(e) => setContainerNumber(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs uppercase outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'vehicleNumber')} *</label>
              <input type="text" required placeholder="KHI-4410" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs uppercase outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'primaryWarehouse')} *</label>
              <select required value={primaryWarehouseId} onChange={(e) => setPrimaryWarehouseId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]">
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'driverName')}</label>
              <input type="text" value={driverName} onChange={(e) => setDriverName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'driverMobile')}</label>
              <input type="text" value={driverMobile} onChange={(e) => setDriverMobile(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'transportCompany')}</label>
              <input type="text" value={transportCompany} onChange={(e) => setTransportCompany(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
          </div>

          {/* Container Items Section */}
          <div className="rounded-lg border border-slate-200 p-3.5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-800">{t('inward', 'itemsSection')}</h4>
                <p className="text-[11px] text-slate-500">Add item quantity, warehouse allocation, and per-unit or fixed charge payable by the party.</p>
              </div>
              <button
                type="button"
                onClick={addItemRow}
                className="inline-flex items-center gap-1 rounded-md bg-[#0f1e36] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#172d4f]"
              >
                <Plus className="h-3 w-3" /> {t('app', 'addRow')}
              </button>
            </div>
            <div className="space-y-3">
              {items.map((item, idx) => {
                const whLocs = locations.filter((l) => l.warehouseId === item.warehouseId);
                const lineTotal = getItemLineTotal(item);
                return (
                  <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                      <div className="sm:col-span-3">
                        <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('inward', 'itemName')} *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. A4 Paper"
                          value={item.itemName}
                          onChange={(e) =>
                            setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, itemName: e.target.value } : x)))
                          }
                          className="h-8 w-full rounded border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-blue-600"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('inward', 'itemCode')}</label>
                        <input
                          type="text"
                          placeholder="Auto"
                          value={item.itemCode}
                          onChange={(e) =>
                            setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, itemCode: e.target.value } : x)))
                          }
                          className="h-8 w-full rounded border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-blue-600"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('inward', 'quantity')} *</label>
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          required
                          value={item.quantity}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x))
                            )
                          }
                          className="h-8 w-full rounded border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-blue-600"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('inward', 'unit')}</label>
                        <select
                          value={item.unit}
                          onChange={(e) =>
                            setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))
                          }
                          className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs outline-none focus:border-blue-600"
                        >
                          {units.map((u) => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('inward', 'warehouse')}</label>
                        <select
                          value={item.warehouseId}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, warehouseId: e.target.value, locationId: '' } : x))
                            )
                          }
                          className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs outline-none focus:border-blue-600"
                        >
                          {warehouses.map((w) => (
                            <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-end sm:col-span-1">
                        <button
                          type="button"
                          disabled={items.length === 1}
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="flex h-8 w-full items-center justify-center rounded border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                          title="Remove item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Row 2: Location + Charge Type + Rate / Amount + Line Total */}
                    <div className="mt-2.5 grid grid-cols-1 gap-2.5 border-t border-slate-200/70 pt-2.5 sm:grid-cols-12">
                      <div className="sm:col-span-3">
                        <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('inward', 'rackLocation')}</label>
                        <select
                          value={item.locationId ?? ''}
                          onChange={(e) =>
                            setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, locationId: e.target.value } : x)))
                          }
                          className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs outline-none focus:border-blue-600"
                        >
                          <option value="">No specific rack/loc</option>
                          {whLocs.map((l) => (
                            <option key={l.id} value={l.id}>{l.code} — {l.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-0.5 block text-[10px] font-medium text-indigo-700">Charge Type (Party Bill)</label>
                        <select
                          value={item.chargeType ?? 'per_unit'}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, chargeType: e.target.value as 'per_unit' | 'fixed' } : x
                              )
                            )
                          }
                          className="h-8 w-full rounded border border-indigo-200 bg-white px-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500"
                        >
                          <option value="per_unit">Per Unit (Qty × Rate)</option>
                          <option value="fixed">Fixed Total Amount</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-0.5 block text-[10px] font-medium text-indigo-700">
                          {item.chargeType === 'fixed' ? `Fixed Amount (${currency})` : `Rate / ${item.unit} (${currency})`}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={item.referenceRate || ''}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, referenceRate: Number(e.target.value) } : x))
                            )
                          }
                          className="h-8 w-full rounded border border-indigo-200 bg-white px-2.5 text-xs font-semibold outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="flex flex-col justify-center rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-1 sm:col-span-3">
                        <span className="text-[10px] font-medium text-emerald-700">Line Total (Party Bill)</span>
                        <span className="text-xs font-bold tabular-nums text-emerald-900">
                          {formatCurrency(lineTotal, currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Optional Overall Container Charge */}
          <div className="flex flex-col gap-2 rounded-lg border border-indigo-200/80 bg-indigo-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h4 className="text-xs font-semibold text-indigo-950">Overall Container Charge (Optional)</h4>
              <p className="text-[11px] text-indigo-800/80">
                Use this if you charge a lump-sum fee on the whole container instead of (or in addition to) per-item rates.
              </p>
            </div>
            <div className="w-full sm:w-52">
              <label className="mb-0.5 block text-[10px] font-semibold text-indigo-800">Amount ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={overallContainerCharge}
                onChange={(e) => setOverallContainerCharge(e.target.value)}
                className="h-9 w-full rounded-md border border-indigo-300 bg-white px-3 text-xs font-bold text-slate-900 outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          {/* Inward Expenses Section */}
          <div className="rounded-lg border border-slate-200 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-800">{t('inward', 'expensesSection')}</h4>
              <button
                type="button"
                onClick={addExpenseRow}
                className="inline-flex items-center gap-1 rounded-md bg-[#1e3a5f] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#172d4f]"
              >
                <Plus className="h-3 w-3" /> {t('app', 'addRow')}
              </button>
            </div>
            <div className="space-y-2.5">
              {expenses.map((exp, idx) => (
                <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/80 p-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <div className="sm:col-span-3">
                      <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('inward', 'expenseName')}</label>
                      <input
                        type="text"
                        placeholder="e.g. Unloading Charges"
                        value={exp.expenseName}
                        onChange={(e) =>
                          setExpenses((prev) => prev.map((x, i) => (i === idx ? { ...x, expenseName: e.target.value } : x)))
                        }
                        className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('inward', 'expenseCategory')}</label>
                      <select
                        value={exp.category}
                        onChange={(e) =>
                          setExpenses((prev) => prev.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)))
                        }
                        className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                      >
                        {expCats.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('app', 'amount')} ({currency})</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={exp.amount}
                        onChange={(e) =>
                          setExpenses((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, amount: Number(e.target.value) } : x))
                          )
                        }
                        className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs font-semibold"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-0.5 block text-[10px] font-medium text-slate-500">{t('inward', 'allocationMethod')}</label>
                      <select
                        value={exp.allocationMethod}
                        onChange={(e) =>
                          setExpenses((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, allocationMethod: e.target.value as InwardExpenseDraft['allocationMethod'] }
                                : x
                            )
                          )
                        }
                        className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                      >
                        <option value="overall">{t('inward', 'overall')}</option>
                        <option value="specific_item">{t('inward', 'specificItem')}</option>
                        <option value="distributed">{t('inward', 'distributed')}</option>
                      </select>
                    </div>
                    <div className="flex items-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => setExpenses((prev) => prev.filter((_, i) => i !== idx))}
                        className="flex h-8 w-full items-center justify-center rounded border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                        title="Remove expense"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    {exp.allocationMethod === 'specific_item' ? (
                      <select
                        value={exp.relatedItemIndex ?? 0}
                        onChange={(e) =>
                          setExpenses((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, relatedItemIndex: Number(e.target.value) } : x))
                          )
                        }
                        className="h-7 rounded border border-slate-300 bg-white px-2 text-xs"
                      >
                        {items.map((it, i) => (
                          <option key={i} value={i}>{it.itemName || `Item #${i + 1}`}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        placeholder="Expense description / note (optional)"
                        value={exp.description}
                        onChange={(e) =>
                          setExpenses((prev) => prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                        }
                        className="h-7 w-full max-w-sm rounded border border-slate-300 bg-white px-2 text-xs"
                      />
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
                      <input
                        type="checkbox"
                        checked={exp.billableToParty}
                        onChange={(e) =>
                          setExpenses((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, billableToParty: e.target.checked } : x))
                          )
                        }
                        className="rounded border-emerald-400"
                      />
                      {t('inward', 'billableToParty')}
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'remarks')}</label>
              <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>

            {/* Live Billing Summary */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-emerald-50/60 p-3.5 text-xs sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-slate-500">{t('inward', 'totalQty')}</div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">{formatNumber(totalQty)}</div>
              </div>
              <div>
                <div className="text-[11px] text-indigo-700">Item / Container Charges</div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-indigo-900">{formatCurrency(totalServiceCharges, currency)}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-600">Billable Expenses</div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-slate-800">{formatCurrency(billableExpenses, currency)}</div>
                {totalExpenses !== billableExpenses && (
                  <div className="text-[10px] text-slate-400">Total exp: {formatCurrency(totalExpenses, currency)}</div>
                )}
              </div>
              <div className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-end">
                <div className="text-[10px] font-semibold uppercase text-emerald-700">Total Party Bill (Ledger)</div>
                <div className="text-base font-bold tabular-nums text-emerald-800">{formatCurrency(totalPartyBill, currency)}</div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172d4f]">{t('inward', 'saveReceipt')}</button>
          </div>
        </form>
      </Modal>

      {/* Receipt View / Print Modal */}
      <Modal
        open={Boolean(viewReceipt)}
        onClose={() => setViewReceipt(null)}
        title={viewReceipt ? `${viewReceipt.receiptNumber} — ${viewReceipt.containerNumber}` : ''}
      >
        {viewReceipt && (() => {
          const vParty = db.parties.find((p) => p.id === viewReceipt.partyId);
          const vSupplier = viewReceipt.supplierId ? db.suppliers.find((s) => s.id === viewReceipt.supplierId) : undefined;
          const compInitials = (activeCompany?.name || 'VW')
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? '')
            .join('') || 'VW';
          return (
          <div className="space-y-4 text-xs">
            {/* Company Letterhead Header */}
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
                    Container Inward Receipt
                  </div>
                  <div className="font-mono text-sm font-bold text-white">{viewReceipt.receiptNumber}</div>
                  <div className="text-[11px] text-slate-300">
                    {formatDate(viewReceipt.receivedAt, activeCompany?.dateFormat, true)}
                  </div>
                </div>
              </div>
              <div className="flex h-1 w-full">
                <div className="w-[55%] bg-emerald-500" />
                <div className="w-[45%] bg-indigo-600" />
              </div>

              {/* Party & Supplier Highlight Strip */}
              <div className="grid grid-cols-1 gap-3 border-b border-indigo-100 bg-indigo-50/60 px-4 py-2.5 sm:grid-cols-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">Party / Goods Owner</div>
                  <div className="text-sm font-bold text-slate-900">
                    {vParty?.name ?? '—'} {vParty?.partyCode ? `(${vParty.partyCode})` : ''}
                  </div>
                  {vParty?.mobile && <div className="text-[11px] text-slate-600">Phone: {vParty.mobile}</div>}
                </div>
                {vSupplier && (
                  <div className="sm:border-s sm:border-indigo-200 sm:ps-3">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-teal-700">Supplier / Vendor</div>
                    <div className="text-sm font-bold text-slate-900">{vSupplier.name}</div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 sm:grid-cols-3">
                <div><span className="text-slate-500">Container:</span> <strong>{viewReceipt.containerNumber}</strong></div>
                <div><span className="text-slate-500">Vehicle:</span> <strong>{viewReceipt.vehicleNumber}</strong></div>
                <div><span className="text-slate-500">Driver:</span> <strong>{viewReceipt.driverName || '—'}</strong></div>
                <div><span className="text-slate-500">Item/Container Charges:</span> <strong>{formatCurrency(viewReceipt.totalServiceCharges ?? 0, currency)}</strong></div>
                <div><span className="text-slate-500">Total Exp:</span> <strong>{formatCurrency(viewReceipt.totalExpenses, currency)}</strong></div>
                <div><span className="font-medium text-emerald-700">Total Party Bill:</span> <strong className="text-emerald-800">{formatCurrency(viewReceipt.totalPartyBill ?? (viewReceipt.totalServiceCharges ?? 0) + viewReceipt.totalExpenses, currency)}</strong></div>
              </div>
            </div>

            <table className="w-full border border-slate-200 text-start">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-2.5 py-1.5 text-start">Item</th>
                  <th className="px-2.5 py-1.5 text-start">Warehouse</th>
                  <th className="px-2.5 py-1.5 text-end">Qty</th>
                  <th className="px-2.5 py-1.5 text-end">Rate</th>
                  <th className="px-2.5 py-1.5 text-end">Item Charge</th>
                  <th className="px-2.5 py-1.5 text-end">Alloc. Expense</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.inwardItems
                  .filter((i) => i.inwardReceiptId === viewReceipt.id)
                  .map((i) => {
                    const wh = db.warehouses.find((w) => w.id === i.warehouseId)?.name ?? '';
                    const loc = db.warehouseLocations.find((l) => l.id === i.locationId)?.code ?? '';
                    return (
                      <tr key={i.id}>
                        <td className="px-2.5 py-1.5 font-medium">{i.itemCode} — {i.itemName}</td>
                        <td className="px-2.5 py-1.5">{wh}{loc ? ` (${loc})` : ''}</td>
                        <td className="px-2.5 py-1.5 text-end tabular-nums">{i.quantity} {i.unit}</td>
                        <td className="px-2.5 py-1.5 text-end tabular-nums">
                          {formatCurrency(i.referenceRate || 0, currency)} {i.chargeType === 'fixed' ? '(Fix)' : '/u'}
                        </td>
                        <td className="px-2.5 py-1.5 text-end font-semibold tabular-nums text-indigo-700">
                          {formatCurrency(i.serviceCharge ?? 0, currency)}
                        </td>
                        <td className="px-2.5 py-1.5 text-end tabular-nums">{formatCurrency(i.allocatedExpense, currency)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>

            <div className="no-print flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <Printer className="h-3.5 w-3.5" /> {t('app', 'print')}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPdf(viewReceipt)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3 py-1.5 text-xs font-medium text-white"
              >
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

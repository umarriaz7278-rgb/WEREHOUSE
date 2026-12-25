import React, { useState } from 'react';
import { ArrowLeftRight, Plus, RotateCcw } from 'lucide-react';
import { Card, Modal, PageHeader, SearchableSelect, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { createStockAdjustment, executeStockTransfer } from '../services/wmsStore';
import { formatDate, formatNumber, nowIsoDateTimeLocal } from '../utils/formatters';

export const TransfersModule: React.FC = () => {
  const { db, setDb, activeCompany, currentUser, t, notify } = useWms();
  const cid = activeCompany?.id ?? '';

  const [modalOpen, setModalOpen] = useState(false);
  const [transferredAt, setTransferredAt] = useState(nowIsoDateTimeLocal());
  const [sourceLotId, setSourceLotId] = useState('');
  const [toWarehouseId, setToWarehouseId] = useState('');
  const [toLocationId, setToLocationId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [remarks, setRemarks] = useState('');

  const activeLots = db.stockLots.filter((l) => l.companyId === cid && l.availableQty > 0);
  const warehouses = db.warehouses.filter((w) => w.companyId === cid && w.status === 'active');
  const locations = db.warehouseLocations.filter((l) => l.companyId === cid && l.warehouseId === toWarehouseId);
  const transfers = db.stockTransfers.filter((tr) => tr.companyId === cid);

  const openModal = () => {
    setTransferredAt(nowIsoDateTimeLocal());
    setSourceLotId(activeLots[0]?.id ?? '');
    setToWarehouseId(warehouses[1]?.id ?? warehouses[0]?.id ?? '');
    setToLocationId('');
    setQuantity('1');
    setRemarks('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !currentUser) return;
    try {
      const next = executeStockTransfer(db, currentUser, activeCompany, {
        transferredAt,
        sourceLotId,
        toWarehouseId,
        toLocationId: toLocationId || undefined,
        quantity: Number(quantity),
        remarks,
      });
      setDb(next);
      setModalOpen(false);
      notify('success', 'Stock transfer completed without altering party ownership.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Transfer failed');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('transfers', 'title')}
        subtitle={t('transfers', 'subtitle')}
        actions={
          <button
            type="button"
            disabled={activeLots.length === 0 || warehouses.length === 0}
            onClick={openModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f] disabled:opacity-50"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            {t('transfers', 'newTransfer')}
          </button>
        }
      />

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('transfers', 'transferNumber')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('app', 'date')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'party')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'itemName')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('transfers', 'fromWarehouse')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('transfers', 'toWarehouse')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('inward', 'quantity')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('activity', 'user')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transfers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                transfers.map((tr) => {
                  const party = db.parties.find((p) => p.id === tr.partyId)?.name ?? '—';
                  const fromWh = db.warehouses.find((w) => w.id === tr.fromWarehouseId)?.name ?? '—';
                  const toWh = db.warehouses.find((w) => w.id === tr.toWarehouseId)?.name ?? '—';
                  return (
                    <tr key={tr.id}>
                      <td className="px-3 py-2 font-mono text-[11px] font-semibold text-[#0f1e36]">{tr.transferNumber}</td>
                      <td className="px-3 py-2 text-slate-600">{formatDate(tr.transferredAt, activeCompany?.dateFormat, true)}</td>
                      <td className="px-3 py-2">{party}</td>
                      <td className="px-3 py-2 font-medium">{tr.itemCode} — {tr.itemName}</td>
                      <td className="px-3 py-2">{fromWh}</td>
                      <td className="px-3 py-2">{toWh}</td>
                      <td className="px-3 py-2 text-end font-semibold tabular-nums">{formatNumber(tr.quantity)} {tr.unit}</td>
                      <td className="px-3 py-2 text-slate-500">{tr.createdBy}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={t('transfers', 'newTransfer')} size="md">
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'date')}</label>
            <input type="datetime-local" required value={transferredAt} onChange={(e) => setTransferredAt(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('transfers', 'sourceLot')} *</label>
            <SearchableSelect
              options={activeLots.map((l) => {
                const wh = warehouses.find((w) => w.id === l.warehouseId)?.name ?? '';
                return {
                  value: l.id,
                  label: `${l.itemName} (${l.containerNumber}) — Avail: ${l.availableQty} ${l.unit}`,
                  sublabel: `${wh} • ${db.parties.find((p) => p.id === l.partyId)?.name ?? ''}`,
                };
              })}
              value={sourceLotId}
              onChange={setSourceLotId}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('transfers', 'toWarehouse')} *</label>
              <select required value={toWarehouseId} onChange={(e) => { setToWarehouseId(e.target.value); setToLocationId(''); }} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'rackLocation')}</label>
              <select value={toLocationId} onChange={(e) => setToLocationId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                <option value="">None</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.code} — {l.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('transfers', 'transferQty')} *</label>
            <input type="number" min="0.01" step="any" required value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'remarks')}</label>
            <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">{t('transfers', 'saveTransfer')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const AdjustmentsModule: React.FC = () => {
  const { db, setDb, activeCompany, currentUser, t, notify, confirmAction, hasPermission } = useWms();
  const cid = activeCompany?.id ?? '';

  const [modalOpen, setModalOpen] = useState(false);
  const [adjustedAt, setAdjustedAt] = useState(nowIsoDateTimeLocal());
  const [stockLotId, setStockLotId] = useState('');
  const [adjustmentType, setAdjustmentType] = useState<'return' | 'damaged' | 'missing' | 'adjustment'>('damaged');
  const [direction, setDirection] = useState<'increase' | 'decrease'>('decrease');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [attachmentNote, setAttachmentNote] = useState('');

  const lots = db.stockLots.filter((l) => l.companyId === cid);
  const adjustments = db.stockAdjustments.filter((a) => a.companyId === cid);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !currentUser) return;
    if (!hasPermission('stockAdjustments')) {
      notify('error', 'Your role is not authorized to perform stock adjustments.');
      return;
    }

    confirmAction({
      title: t('app', 'confirmAction'),
      message: `Authorize ${adjustmentType.toUpperCase()} of ${quantity} units? This will update custody stock and record an audit log entry.`,
      onConfirm: () => {
        try {
          const next = createStockAdjustment(db, currentUser, activeCompany, {
            adjustedAt,
            stockLotId,
            adjustmentType,
            quantity: Number(quantity),
            reason,
            attachmentNote,
            direction,
          });
          setDb(next);
          setModalOpen(false);
          notify('success', 'Stock adjustment authorized and applied.');
        } catch (err) {
          notify('error', err instanceof Error ? err.message : 'Adjustment failed');
        }
      },
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('adjustments', 'title')}
        subtitle={t('adjustments', 'subtitle')}
        actions={
          <button
            type="button"
            disabled={lots.length === 0}
            onClick={() => {
              setAdjustedAt(nowIsoDateTimeLocal());
              setStockLotId(lots[0]?.id ?? '');
              setQuantity('1');
              setReason('');
              setAttachmentNote('');
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('adjustments', 'newAdjustment')}
          </button>
        }
      />

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('adjustments', 'adjustmentNumber')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('app', 'date')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('adjustments', 'type')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'party')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'itemName')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('inward', 'quantity')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('adjustments', 'reason')}</th>
                <th className="px-3 py-2 text-start font-medium">Authorized By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {adjustments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                adjustments.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2 font-mono text-[11px] font-semibold">{a.adjustmentNumber}</td>
                    <td className="px-3 py-2 text-slate-600">{formatDate(a.adjustedAt, activeCompany?.dateFormat, true)}</td>
                    <td className="px-3 py-2"><StatusBadge status={a.adjustmentType} /></td>
                    <td className="px-3 py-2">{db.parties.find((p) => p.id === a.partyId)?.name ?? '—'}</td>
                    <td className="px-3 py-2 font-medium">{a.itemCode} — {a.itemName}</td>
                    <td className="px-3 py-2 text-end font-semibold tabular-nums">{formatNumber(a.quantity)} {a.unit}</td>
                    <td className="px-3 py-2 text-slate-600">{a.reason}</td>
                    <td className="px-3 py-2 text-slate-500">{a.authorizedBy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={t('adjustments', 'newAdjustment')} size="md">
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'date')}</label>
            <input type="datetime-local" required value={adjustedAt} onChange={(e) => setAdjustedAt(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('transfers', 'sourceLot')} *</label>
            <SearchableSelect
              options={lots.map((l) => ({
                value: l.id,
                label: `${l.itemName} (${l.inwardReceiptNumber}) — Avail: ${l.availableQty} ${l.unit}`,
                sublabel: db.parties.find((p) => p.id === l.partyId)?.name,
              }))}
              value={stockLotId}
              onChange={setStockLotId}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('adjustments', 'type')}</label>
              <select
                value={adjustmentType}
                onChange={(e) => setAdjustmentType(e.target.value as 'return' | 'damaged' | 'missing' | 'adjustment')}
                className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs"
              >
                <option value="return">{t('adjustments', 'returnType')}</option>
                <option value="damaged">{t('adjustments', 'damagedType')}</option>
                <option value="missing">{t('adjustments', 'missingType')}</option>
                <option value="adjustment">{t('adjustments', 'adjustmentType')}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'quantity')} *</label>
              <input type="number" min="0.01" step="any" required value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
          </div>
          {adjustmentType === 'adjustment' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Direction</label>
              <select value={direction} onChange={(e) => setDirection(e.target.value as 'increase' | 'decrease')} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                <option value="decrease">Decrease Stock</option>
                <option value="increase">Increase Stock</option>
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('adjustments', 'reason')} *</label>
            <input type="text" required value={reason} onChange={(e) => setReason(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('adjustments', 'attachmentNote')}</label>
            <input type="text" placeholder="Photo / Survey report reference" value={attachmentNote} onChange={(e) => setAttachmentNote(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">
              <RotateCcw className="h-3.5 w-3.5" /> {t('adjustments', 'saveAdjustment')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

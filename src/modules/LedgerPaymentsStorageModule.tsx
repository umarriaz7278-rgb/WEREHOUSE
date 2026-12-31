import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, Plus, Printer } from 'lucide-react';
import { Card, Modal, PageHeader, SearchableSelect, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { exportReceiptPdf, exportTableToExcel, exportTableToPdf } from '../services/exportService';
import { computePartyBalance, createStorageBill, recordPaymentReceipt } from '../services/wmsStore';
import type { PaymentReceipt, StorageChargeMethod } from '../types/wms';
import { daysBetweenInclusive, formatCurrency, formatDate, nowIsoDateTimeLocal, todayIsoDate } from '../utils/formatters';

export const PartyLedgerModule: React.FC<{ initialPartyId?: string | null }> = ({ initialPartyId }) => {
  const { db, activeCompany, t } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const parties = db.parties.filter((p) => p.companyId === cid);
  const [partyId, setPartyId] = useState(initialPartyId || parties[0]?.id || '');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    if (initialPartyId) setPartyId(initialPartyId);
  }, [initialPartyId]);

  const selectedParty = parties.find((p) => p.id === partyId);
  const summary = partyId ? computePartyBalance(db, cid, partyId) : null;

  const rows = useMemo(() => {
    if (!partyId) return [];
    const entries = db.partyLedgerEntries
      .filter((e) => e.companyId === cid && e.partyId === partyId)
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.createdAt.localeCompare(b.createdAt));

    let running = 0;
    return entries
      .map((e) => {
        running = Math.round((running + e.debit - e.credit) * 100) / 100;
        return { ...e, runningBalance: running };
      })
      .filter((e) => {
        const d = e.entryDate.slice(0, 10);
        if (fromDate && d < fromDate) return false;
        if (toDate && d > toDate) return false;
        return true;
      });
  }, [db.partyLedgerEntries, cid, partyId, fromDate, toDate]);

  const cols = [
    { header: 'Date', key: 'date' },
    { header: 'Receipt #', key: 'receipt' },
    { header: 'Type', key: 'type' },
    { header: 'Description', key: 'desc' },
    { header: 'Debit', key: 'debit' },
    { header: 'Credit', key: 'credit' },
    { header: 'Balance', key: 'balance' },
  ];

  const exportRows = rows.map((r) => ({
    date: formatDate(r.entryDate, activeCompany?.dateFormat),
    receipt: r.receiptNumber,
    type: r.transactionType.replace(/_/g, ' '),
    desc: r.description,
    debit: r.debit > 0 ? r.debit.toFixed(2) : '0.00',
    credit: r.credit > 0 ? r.credit.toFixed(2) : '0.00',
    balance: r.runningBalance.toFixed(2),
  }));

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('ledger', 'title')}
        subtitle={t('ledger', 'subtitle')}
        actions={
          selectedParty && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <Printer className="h-3.5 w-3.5" /> {t('app', 'print')}
              </button>
              <button
                type="button"
                onClick={() => exportTableToExcel(`Ledger-${selectedParty.name}`, cols, exportRows)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" /> {t('app', 'exportExcel')}
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableToPdf(
                    activeCompany,
                    'Party Ledger Statement',
                    `Party: ${selectedParty.name} (${selectedParty.partyCode})`,
                    cols,
                    exportRows,
                    summary
                      ? [
                          { label: 'Total Charges', value: formatCurrency(summary.totalCharges, currency) },
                          { label: 'Payments Received', value: formatCurrency(summary.paymentsReceived, currency) },
                          { label: 'Outstanding Balance', value: formatCurrency(summary.remainingBalance, currency) },
                        ]
                      : undefined
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3 py-1.5 text-xs font-medium text-white"
              >
                <FileDown className="h-3.5 w-3.5" /> {t('app', 'exportPdf')}
              </button>
            </div>
          )
        }
      />

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('ledger', 'selectParty')}</label>
            <SearchableSelect
              options={parties.map((p) => ({ value: p.id, label: `${p.partyCode} — ${p.name}`, sublabel: p.mobile }))}
              value={partyId}
              onChange={setPartyId}
              placeholder="Choose party..."
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('ledger', 'fromDate')}</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('ledger', 'toDate')}</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
        </div>
      </Card>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {[
            { label: t('ledger', 'openingBalance'), value: summary.opening },
            { label: t('ledger', 'inwardCharges'), value: summary.inwardCharges },
            { label: t('ledger', 'outwardCharges'), value: summary.outwardCharges },
            { label: t('ledger', 'storageCharges'), value: summary.storageCharges },
            { label: t('ledger', 'totalCharges'), value: summary.totalCharges },
            { label: t('ledger', 'paymentsReceived'), value: summary.paymentsReceived, green: true },
            { label: t('ledger', 'remainingBalance'), value: summary.remainingBalance, bold: true },
          ].map((box, i) => (
            <div key={i} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="text-[11px] text-slate-500">{box.label}</div>
              <div
                className={`mt-1 text-sm tabular-nums ${
                  box.bold ? 'font-bold text-[#0f1e36]' : box.green ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-800'
                }`}
              >
                {formatCurrency(box.value, currency)}
              </div>
            </div>
          ))}
        </div>
      )}

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('app', 'date')}</th>
                <th className="px-3 py-2 text-start font-medium">Receipt #</th>
                <th className="px-3 py-2 text-start font-medium">{t('ledger', 'transactionType')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('app', 'description')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('ledger', 'debit')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('ledger', 'credit')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('ledger', 'runningBalance')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-600">{formatDate(r.entryDate, activeCompany?.dateFormat)}</td>
                    <td className="px-3 py-2 font-mono text-[11px] font-semibold text-slate-700">{r.receiptNumber}</td>
                    <td className="px-3 py-2 capitalize">{r.transactionType.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-2 text-slate-700">{r.description}</td>
                    <td className="px-3 py-2 text-end tabular-nums text-rose-700">
                      {r.debit > 0 ? formatCurrency(r.debit, currency) : '—'}
                    </td>
                    <td className="px-3 py-2 text-end tabular-nums text-emerald-700">
                      {r.credit > 0 ? formatCurrency(r.credit, currency) : '—'}
                    </td>
                    <td className="px-3 py-2 text-end font-semibold tabular-nums text-slate-900">
                      {formatCurrency(r.runningBalance, currency)}
                    </td>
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

export const PaymentsModule: React.FC = () => {
  const { db, setDb, activeCompany, currentUser, t, notify } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const parties = db.parties.filter((p) => p.companyId === cid && p.status === 'active');
  const accounts = db.cashBankAccounts.filter((a) => a.companyId === cid && a.isActive);
  const payments = db.paymentReceipts.filter((p) => p.companyId === cid);

  const [modalOpen, setModalOpen] = useState(false);
  const [partyId, setPartyId] = useState('');
  const [paymentDate, setPaymentDate] = useState(nowIsoDateTimeLocal());
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer' | 'cheque' | 'other'>('cash');
  const [accountId, setAccountId] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [remarks, setRemarks] = useState('');

  const openModal = () => {
    setPartyId(parties[0]?.id ?? '');
    setPaymentDate(nowIsoDateTimeLocal());
    setAmount('');
    setPaymentMethod('cash');
    setAccountId(accounts[0]?.id ?? '');
    setTransactionReference('');
    setRemarks('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !currentUser) return;
    try {
      const { db: next, payment } = recordPaymentReceipt(db, currentUser, activeCompany, {
        partyId,
        paymentDate,
        amount: Number(amount),
        paymentMethod,
        accountId,
        transactionReference,
        remarks,
      });
      setDb(next);
      setModalOpen(false);
      notify('success', `Payment receipt ${payment.receiptNumber} recorded and party ledger updated.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Payment failed');
    }
  };

  const handlePdf = (p: PaymentReceipt) => {
    const party = db.parties.find((x) => x.id === p.partyId);
    const acc = db.cashBankAccounts.find((a) => a.id === p.accountId);
    exportReceiptPdf({
      company: activeCompany,
      docTitle: 'PAYMENT RECEIPT',
      receiptNumber: p.receiptNumber,
      dateStr: formatDate(p.paymentDate, activeCompany?.dateFormat, true),
      partyHeader: {
        partyName: party?.name ?? '—',
        partyCode: party?.partyCode,
        partyPhone: party?.mobile,
      },
      metaFields: [
        { label: 'Payment Method', value: p.paymentMethod.replace('_', ' ').toUpperCase() },
        { label: 'Deposited Account', value: acc?.name ?? '—' },
        { label: 'Reference #', value: p.transactionReference || '—' },
        { label: 'Status', value: p.status.toUpperCase() },
      ],
      itemColumns: [
        { header: 'Description', key: 'desc' },
        { header: 'Method', key: 'method' },
        { header: 'Amount Received', key: 'amount' },
      ],
      itemRows: [
        {
          desc: `Account settlement / payment against warehouse services (${party?.partyCode ?? ''})`,
          method: p.paymentMethod.replace('_', ' '),
          amount: formatCurrency(p.amount, currency),
        },
      ],
      summaryLines: [{ label: 'Total Amount Received', value: formatCurrency(p.amount, currency) }],
      remarks: p.remarks,
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('payments', 'title')}
        subtitle={t('payments', 'subtitle')}
        actions={
          <button
            type="button"
            disabled={parties.length === 0 || accounts.length === 0}
            onClick={openModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('payments', 'recordPayment')}
          </button>
        }
      />

      {accounts.length === 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          Payment record karne ke liye pehle <strong>Income &amp; Expenses</strong> tab mein ja kar kam az kam ek <strong>Cash / Bank Account</strong> add karein.
        </div>
      )}

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('payments', 'receiptNumber')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('payments', 'paymentDate')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'party')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('payments', 'paymentMethod')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('payments', 'account')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('payments', 'transactionRef')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('app', 'amount')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('app', 'actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-mono text-[11px] font-semibold text-[#0f1e36]">{p.receiptNumber}</td>
                    <td className="px-3 py-2 text-slate-600">{formatDate(p.paymentDate, activeCompany?.dateFormat, true)}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{parties.find((x) => x.id === p.partyId)?.name ?? '—'}</td>
                    <td className="px-3 py-2 capitalize">{p.paymentMethod.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-2">{accounts.find((a) => a.id === p.accountId)?.name ?? '—'}</td>
                    <td className="px-3 py-2 font-mono text-slate-500">{p.transactionReference || '—'}</td>
                    <td className="px-3 py-2 text-end font-semibold tabular-nums text-emerald-700">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="px-3 py-2 text-end">
                      <button
                        type="button"
                        onClick={() => handlePdf(p)}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        title={t('app', 'exportPdf')}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={t('payments', 'recordPayment')} size="md">
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'party')} *</label>
            <SearchableSelect
              options={parties.map((p) => {
                const bal = computePartyBalance(db, cid, p.id).remainingBalance;
                return { value: p.id, label: p.name, sublabel: `Outstanding: ${formatCurrency(bal, currency)}` };
              })}
              value={partyId}
              onChange={setPartyId}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('payments', 'paymentDate')} *</label>
              <input type="datetime-local" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'amount')} *</label>
              <input type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('payments', 'paymentMethod')}</label>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'bank_transfer' | 'cheque' | 'other')} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                <option value="cash">{t('payments', 'cash')}</option>
                <option value="bank_transfer">{t('payments', 'bank_transfer')}</option>
                <option value="cheque">{t('payments', 'cheque')}</option>
                <option value="other">{t('payments', 'other')}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('payments', 'account')} *</label>
              <select required value={accountId} onChange={(e) => setAccountId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('payments', 'transactionRef')}</label>
            <input type="text" value={transactionReference} onChange={(e) => setTransactionReference(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'remarks')}</label>
            <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">{t('payments', 'savePayment')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const StorageChargesModule: React.FC = () => {
  const { db, setDb, activeCompany, currentUser, t, notify } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const parties = db.parties.filter((p) => p.companyId === cid);
  const [partyId, setPartyId] = useState(parties[0]?.id ?? '');
  const [stockLotId, setStockLotId] = useState('');
  const [method, setMethod] = useState<StorageChargeMethod>('per_carton_per_day');
  const [periodStart, setPeriodStart] = useState(todayIsoDate());
  const [periodEnd, setPeriodEnd] = useState(todayIsoDate());
  const [billedQuantity, setBilledQuantity] = useState('1');
  const [rate, setRate] = useState('10');

  const partyLots = db.stockLots.filter((l) => l.companyId === cid && l.partyId === partyId && l.availableQty > 0);
  const bills = db.storageBillingRecords.filter((b) => b.companyId === cid);

  const days = method === 'fixed_monthly' ? 30 : daysBetweenInclusive(periodStart, periodEnd);
  const previewTotal = method === 'fixed_monthly' ? Number(rate) || 0 : (Number(billedQuantity) || 0) * days * (Number(rate) || 0);

  const handleSelectLot = (lotId: string) => {
    setStockLotId(lotId);
    const lot = partyLots.find((l) => l.id === lotId);
    if (lot) {
      setBilledQuantity(String(lot.availableQty));
      setPeriodStart(lot.receivedAt.slice(0, 10));
    }
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !currentUser || !partyId) return;
    try {
      const { db: next, bill } = createStorageBill(db, currentUser, activeCompany, {
        partyId,
        stockLotId: stockLotId || undefined,
        method,
        periodStart,
        periodEnd,
        billedQuantity: Number(billedQuantity),
        rate: Number(rate),
      });
      setDb(next);
      notify('success', `Storage bill ${bill.billNumber} posted (${formatCurrency(bill.totalAmount, currency)}).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Storage billing failed');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t('storage', 'title')} subtitle={t('storage', 'subtitle')} />

      <Card title={t('storage', 'calculateTitle')}>
        <form onSubmit={handleGenerate} className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'party')} *</label>
            <select
              required
              value={partyId}
              onChange={(e) => {
                setPartyId(e.target.value);
                setStockLotId('');
              }}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs"
            >
              <option value="">Select Party...</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Stock Lot (Optional)</label>
            <select value={stockLotId} onChange={(e) => handleSelectLot(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
              <option value="">All / Party Level</option>
              {partyLots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.itemName} ({l.containerNumber}) — Rem: {l.availableQty} {l.unit}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('storage', 'method')}</label>
            <select value={method} onChange={(e) => setMethod(e.target.value as StorageChargeMethod)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
              <option value="per_carton_per_day">{t('storage', 'per_carton_per_day')}</option>
              <option value="per_pallet_per_day">{t('storage', 'per_pallet_per_day')}</option>
              <option value="per_container_per_day">{t('storage', 'per_container_per_day')}</option>
              <option value="per_sqft_per_day">{t('storage', 'per_sqft_per_day')}</option>
              <option value="fixed_monthly">{t('storage', 'fixed_monthly')}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('storage', 'billedQty')} *</label>
            <input type="number" min="0.01" step="any" required value={billedQuantity} onChange={(e) => setBilledQuantity(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('storage', 'periodStart')} *</label>
            <input type="date" required value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('storage', 'periodEnd')} *</label>
            <input type="date" required value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('storage', 'rate')} ({currency}) *</label>
            <input type="number" min="0.01" step="0.01" required value={rate} onChange={(e) => setRate(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div className="flex items-end justify-between gap-2 rounded-md bg-slate-50 px-3 py-1.5">
            <div className="text-xs">
              <div className="text-slate-500">{days} {t('storage', 'days')}</div>
              <div className="font-bold tabular-nums text-[#0f1e36]">{formatCurrency(previewTotal, currency)}</div>
            </div>
            <button type="submit" className="h-8 rounded-md bg-[#0f1e36] px-3 text-xs font-medium text-white hover:bg-[#172d4f]">
              {t('storage', 'generateBill')}
            </button>
          </div>
        </form>
      </Card>

      <Card title="Storage Billing History">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">Bill #</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'party')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('storage', 'method')}</th>
                <th className="px-3 py-2 text-start font-medium">Period</th>
                <th className="px-3 py-2 text-end font-medium">{t('storage', 'days')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('storage', 'billedQty')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('storage', 'rate')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('app', 'total')}</th>
                <th className="px-3 py-2 text-center font-medium">{t('app', 'status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bills.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                bills.map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2 font-mono text-[11px] font-semibold">{b.billNumber}</td>
                    <td className="px-3 py-2 font-medium">{parties.find((p) => p.id === b.partyId)?.name ?? '—'}</td>
                    <td className="px-3 py-2 capitalize">{b.method.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-2 text-slate-600">{b.periodStart} → {b.periodEnd}</td>
                    <td className="px-3 py-2 text-end tabular-nums">{b.daysCount}</td>
                    <td className="px-3 py-2 text-end tabular-nums">{b.billedQuantity}</td>
                    <td className="px-3 py-2 text-end tabular-nums">{formatCurrency(b.rate, currency)}</td>
                    <td className="px-3 py-2 text-end font-semibold tabular-nums">{formatCurrency(b.totalAmount, currency)}</td>
                    <td className="px-3 py-2 text-center"><StatusBadge status={b.status} /></td>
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

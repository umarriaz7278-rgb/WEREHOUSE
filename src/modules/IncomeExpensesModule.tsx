import React, { useState } from 'react';
import { Landmark, Plus } from 'lucide-react';
import { Card, Modal, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { appendActivity, createManualIncomeExpense, saveDatabase } from '../services/wmsStore';
import { createId, formatCurrency, formatDate, nowIsoDateTimeLocal } from '../utils/formatters';

export const IncomeExpensesModule: React.FC = () => {
  const { db, setDb, activeCompany, currentUser, t, notify } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const accounts = db.cashBankAccounts.filter((a) => a.companyId === cid);
  const entries = db.incomeExpenseEntries.filter((e) => e.companyId === cid && !e.isAutoBilledService);

  const incomeCats = activeCompany?.categories.incomeCategories ?? ['Unloading Charges', 'Loading Charges', 'Storage Charges', 'Other Warehouse Services'];
  const expenseCats = activeCompany?.categories.businessExpenseCategories ?? ['Warehouse Rent', 'Electricity Bills', 'Employee Salaries', 'Other Expenses'];

  const [entryModal, setEntryModal] = useState(false);
  const [accountModal, setAccountModal] = useState(false);

  const [entryDate, setEntryDate] = useState(nowIsoDateTimeLocal());
  const [entryType, setEntryType] = useState<'income' | 'expense'>('expense');
  const [category, setCategory] = useState(expenseCats[0] ?? 'Warehouse Rent');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [description, setDescription] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');

  // Account form
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<'cash' | 'bank'>('bank');
  const [accNumber, setAccNumber] = useState('');
  const [accOpening, setAccOpening] = useState('0');

  const totalIncome = entries.filter((e) => e.entryType === 'income').reduce((s, e) => s + e.amount, 0);
  const totalExpenses = entries.filter((e) => e.entryType === 'expense').reduce((s, e) => s + e.amount, 0);
  const netProfit = totalIncome - totalExpenses;

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !currentUser) return;
    try {
      const next = createManualIncomeExpense(db, currentUser, activeCompany, {
        entryDate,
        entryType,
        category,
        amount: Number(amount),
        accountId,
        description,
        referenceNumber,
      });
      setDb(next);
      setEntryModal(false);
      notify('success', t('app', 'successSaved'));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save entry');
    }
  };

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !cid) return;
    const bal = Number(accOpening) || 0;
    const newAcc = {
      id: createId(),
      companyId: cid,
      name: accName.trim(),
      accountType: accType,
      accountNumber: accNumber.trim(),
      openingBalance: bal,
      currentBalance: bal,
      isActive: true,
    };
    let next = { ...db, cashBankAccounts: [...db.cashBankAccounts, newAcc] };
    next = appendActivity(next, currentUser, 'Finance', 'CREATE_ACCOUNT', `Added ${accType} account: ${newAcc.name}`);
    saveDatabase(next);
    setDb(next);
    setAccountModal(false);
    setAccName('');
    setAccNumber('');
    setAccOpening('0');
    notify('success', t('app', 'successSaved'));
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('finance', 'title')}
        subtitle={t('finance', 'subtitle')}
        actions={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAccountModal(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Landmark className="h-3.5 w-3.5" /> Add Cash / Bank Account
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryDate(nowIsoDateTimeLocal());
                setEntryType('expense');
                setCategory(expenseCats[0] ?? 'Warehouse Rent');
                setAmount('');
                setAccountId(accounts[0]?.id ?? '');
                setDescription('');
                setReferenceNumber('');
                setEntryModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f]"
            >
              <Plus className="h-3.5 w-3.5" /> {t('finance', 'addEntry')}
            </button>
          </div>
        }
      />

      <div className="rounded-md border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
        {t('finance', 'accountingRuleBanner')}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">{t('finance', 'totalIncome')}</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-emerald-700">{formatCurrency(totalIncome, currency)}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">{t('finance', 'totalExpenses')}</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-rose-700">{formatCurrency(totalExpenses, currency)}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">{t('finance', 'netProfit')}</div>
          <div className={`mt-1 text-xl font-bold tabular-nums ${netProfit >= 0 ? 'text-[#0f1e36]' : 'text-rose-700'}`}>
            {formatCurrency(netProfit, currency)}
          </div>
        </div>
      </div>

      <Card title={t('finance', 'cashBankBalances')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {accounts.map((a) => (
            <div key={a.id} className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">{a.name}</span>
                <StatusBadge status={a.accountType} variant="neutral" />
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{a.accountNumber || '—'}</div>
              <div className="mt-2 text-base font-bold tabular-nums text-[#0f1e36]">
                {formatCurrency(a.currentBalance, currency)}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Income & Operating Expense Ledger">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('app', 'date')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('finance', 'entryType')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('finance', 'category')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('app', 'description')}</th>
                <th className="px-3 py-2 text-start font-medium">Ref #</th>
                <th className="px-3 py-2 text-end font-medium">{t('app', 'amount')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('activity', 'user')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-400">{t('app', 'noResults')}</td>
                </tr>
              ) : (
                entries.map((e) => (
                  <tr key={e.id}>
                    <td className="px-3 py-2 text-slate-600">{formatDate(e.entryDate, activeCompany?.dateFormat, true)}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={e.entryType} variant={e.entryType === 'income' ? 'success' : 'danger'} />
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-800">{e.category}</td>
                    <td className="px-3 py-2 text-slate-600">{e.description}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{e.referenceNumber || '—'}</td>
                    <td className={`px-3 py-2 text-end font-semibold tabular-nums ${e.entryType === 'income' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {formatCurrency(e.amount, currency)}
                    </td>
                    <td className="px-3 py-2 text-slate-500">{e.createdBy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={entryModal} onClose={() => setEntryModal(false)} title={t('finance', 'addEntry')} size="md">
        <form onSubmit={handleSaveEntry} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('finance', 'entryType')}</label>
              <select
                value={entryType}
                onChange={(e) => {
                  const nextType = e.target.value as 'income' | 'expense';
                  setEntryType(nextType);
                  setCategory(nextType === 'income' ? incomeCats[0] : expenseCats[0]);
                }}
                className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs"
              >
                <option value="expense">{t('finance', 'expense')}</option>
                <option value="income">{t('finance', 'income')}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('finance', 'category')}</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                {(entryType === 'income' ? incomeCats : expenseCats).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'date')}</label>
              <input type="datetime-local" required value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'amount')} *</label>
              <input type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('finance', 'account')} *</label>
              <select required value={accountId} onChange={(e) => setAccountId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Reference #</label>
              <input type="text" value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'description')} *</label>
            <input type="text" required value={description} onChange={(e) => setDescription(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEntryModal(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">{t('app', 'save')}</button>
          </div>
        </form>
      </Modal>

      <Modal open={accountModal} onClose={() => setAccountModal(false)} title="Add Cash / Bank Account" size="md">
        <form onSubmit={handleAddAccount} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Account Name *</label>
            <input type="text" required placeholder="HBL Main Corporate Account" value={accName} onChange={(e) => setAccName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Type</label>
              <select value={accType} onChange={(e) => setAccType(e.target.value as 'cash' | 'bank')} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
                <option value="bank">Bank Account</option>
                <option value="cash">Cash Account</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Account Number</label>
              <input type="text" value={accNumber} onChange={(e) => setAccNumber(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Opening Balance</label>
            <input type="number" step="0.01" value={accOpening} onChange={(e) => setAccOpening(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAccountModal(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">{t('app', 'save')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

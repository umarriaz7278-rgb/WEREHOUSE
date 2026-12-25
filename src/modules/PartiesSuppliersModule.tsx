import React, { useState } from 'react';
import { BookOpen, Edit3, Plus, Search } from 'lucide-react';
import { Card, Modal, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { appendActivity, computePartyBalance, createParty, createSupplier, saveDatabase } from '../services/wmsStore';
import type { ModuleKey, Party, Supplier } from '../types/wms';
import { formatCurrency, formatNumber } from '../utils/formatters';

export const PartiesModule: React.FC<{
  onOpenLedger: (partyId: string) => void;
  onNavigate?: (m: ModuleKey) => void;
}> = ({ onOpenLedger }) => {
  const { db, setDb, activeCompany, currentUser, t, notify } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Party | null>(null);
  const [viewParty, setViewParty] = useState<Party | null>(null);

  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobile, setMobile] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [email, setEmail] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [remarks, setRemarks] = useState('');

  const parties = db.parties
    .filter((p) => p.companyId === cid)
    .filter(
      (p) =>
        !query ||
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        p.partyCode.toLowerCase().includes(query.toLowerCase()) ||
        p.mobile.includes(query)
    );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setContactPerson('');
    setMobile('');
    setWhatsapp('');
    setAddress('');
    setCity('');
    setEmail('');
    setOpeningBalance('0');
    setStatus('active');
    setRemarks('');
    setModalOpen(true);
  };

  const openEdit = (p: Party) => {
    setEditing(p);
    setName(p.name);
    setContactPerson(p.contactPerson);
    setMobile(p.mobile);
    setWhatsapp(p.whatsapp);
    setAddress(p.address);
    setCity(p.city);
    setEmail(p.email);
    setOpeningBalance(String(p.openingBalance));
    setStatus(p.status);
    setRemarks(p.remarks);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !currentUser) return;
    try {
      if (editing) {
        let next = {
          ...db,
          parties: db.parties.map((p) =>
            p.id === editing.id
              ? { ...p, name, contactPerson, mobile, whatsapp, address, city, email, status, remarks }
              : p
          ),
        };
        next = appendActivity(next, currentUser, 'Parties', 'UPDATE', `Updated party ${editing.partyCode} - ${name}`);
        saveDatabase(next);
        setDb(next);
        notify('success', t('app', 'successUpdated'));
      } else {
        const next = createParty(db, currentUser, activeCompany, {
          name,
          contactPerson,
          mobile,
          whatsapp,
          address,
          city,
          email,
          openingBalance: Number(openingBalance) || 0,
          status,
          remarks,
        });
        setDb(next);
        notify('success', t('app', 'successSaved'));
      }
      setModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save party');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('parties', 'title')}
        subtitle={t('parties', 'subtitle')}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f]"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('parties', 'addParty')}
          </button>
        }
      />

      <Card>
        <div className="mb-3 flex items-center gap-2">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search party name, code, mobile..."
              className="h-8 w-full rounded-md border border-slate-200 pe-3 ps-8 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('parties', 'partyCode')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('parties', 'partyName')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('parties', 'contactPerson')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('parties', 'mobile')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('parties', 'city')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('parties', 'totalContainers')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('parties', 'currentStock')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('parties', 'currentBalance')}</th>
                <th className="px-3 py-2 text-center font-medium">{t('app', 'status')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('app', 'actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {parties.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                parties.map((p) => {
                  const containers = db.inwardReceipts.filter(
                    (r) => r.companyId === cid && r.partyId === p.id && r.status === 'approved'
                  ).length;
                  const stockQty = db.stockLots
                    .filter((l) => l.companyId === cid && l.partyId === p.id)
                    .reduce((s, l) => s + l.availableQty, 0);
                  const bal = computePartyBalance(db, cid, p.id).remainingBalance;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono text-[11px] font-medium text-slate-700">{p.partyCode}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        <button type="button" onClick={() => setViewParty(p)} className="hover:underline">
                          {p.name}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{p.contactPerson || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{p.mobile}</td>
                      <td className="px-3 py-2 text-slate-600">{p.city || '—'}</td>
                      <td className="px-3 py-2 text-end tabular-nums">{containers}</td>
                      <td className="px-3 py-2 text-end tabular-nums">{formatNumber(stockQty)}</td>
                      <td className="px-3 py-2 text-end font-semibold tabular-nums text-slate-900">
                        {formatCurrency(bal, currency)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-3 py-2 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenLedger(p.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-[#0f1e36] hover:bg-slate-100"
                          >
                            <BookOpen className="h-3 w-3" />
                            {t('parties', 'viewLedger')}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3 w-3" />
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? t('app', 'edit') : t('parties', 'addParty')}>
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('parties', 'partyName')} *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('parties', 'contactPerson')}</label>
            <input
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('parties', 'mobile')} *</label>
            <input
              type="text"
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('parties', 'whatsapp')}</label>
            <input
              type="text"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('parties', 'city')}</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('parties', 'email')}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('parties', 'address')}</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
          {!editing && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('parties', 'openingBalance')}</label>
              <input
                type="number"
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'status')}</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
            >
              <option value="active">{t('app', 'active')}</option>
              <option value="inactive">{t('app', 'inactive')}</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'remarks')}</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]"
            />
          </div>
          <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('app', 'cancel')}
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white hover:bg-[#172d4f]"
            >
              {t('app', 'save')}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(viewParty)} onClose={() => setViewParty(null)} title={viewParty ? `${viewParty.partyCode} — ${viewParty.name}` : ''}>
        {viewParty && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
              <div><span className="text-slate-500">Contact:</span> <strong>{viewParty.contactPerson || '—'}</strong></div>
              <div><span className="text-slate-500">Mobile:</span> <strong>{viewParty.mobile}</strong></div>
              <div><span className="text-slate-500">WhatsApp:</span> <strong>{viewParty.whatsapp || '—'}</strong></div>
              <div><span className="text-slate-500">City:</span> <strong>{viewParty.city || '—'}</strong></div>
              <div className="col-span-2"><span className="text-slate-500">Address:</span> <strong>{viewParty.address || '—'}</strong></div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const id = viewParty.id;
                  setViewParty(null);
                  onOpenLedger(id);
                }}
                className="rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white"
              >
                {t('parties', 'viewLedger')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const SuppliersModule: React.FC = () => {
  const { db, setDb, activeCompany, currentUser, t, notify } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [name, setName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');

  const suppliers = db.suppliers.filter((s) => s.companyId === cid);

  const openNew = () => {
    setEditing(null);
    setName('');
    setContactNumber('');
    setAddress('');
    setOpeningBalance('0');
    setRemarks('');
    setStatus('active');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany || !currentUser) return;
    if (editing) {
      let next = {
        ...db,
        suppliers: db.suppliers.map((s) =>
          s.id === editing.id
            ? { ...s, name, contactNumber, address, openingBalance: Number(openingBalance) || 0, status, remarks }
            : s
        ),
      };
      next = appendActivity(next, currentUser, 'Suppliers', 'UPDATE', `Updated supplier ${editing.supplierCode} - ${name}`);
      saveDatabase(next);
      setDb(next);
      notify('success', t('app', 'successUpdated'));
    } else {
      const next = createSupplier(db, currentUser, activeCompany, {
        name,
        contactNumber,
        address,
        openingBalance: Number(openingBalance) || 0,
        status,
        remarks,
      });
      setDb(next);
      notify('success', t('app', 'successSaved'));
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('suppliers', 'title')}
        subtitle={t('suppliers', 'subtitle')}
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f]"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('suppliers', 'addSupplier')}
          </button>
        }
      />

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">{t('suppliers', 'supplierCode')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('suppliers', 'supplierName')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('suppliers', 'contactNumber')}</th>
                <th className="px-3 py-2 text-start font-medium">{t('suppliers', 'address')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('suppliers', 'openingBalance')}</th>
                <th className="px-3 py-2 text-end font-medium">Linked Inwards</th>
                <th className="px-3 py-2 text-center font-medium">{t('app', 'status')}</th>
                <th className="px-3 py-2 text-end font-medium">{t('app', 'actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suppliers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => {
                  const linkedCount = db.inwardReceipts.filter(
                    (r) => r.companyId === cid && r.supplierId === s.id
                  ).length;
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono text-[11px] font-medium text-slate-700">{s.supplierCode}</td>
                      <td className="px-3 py-2 font-semibold text-slate-900">{s.name}</td>
                      <td className="px-3 py-2 text-slate-600">{s.contactNumber || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{s.address || '—'}</td>
                      <td className="px-3 py-2 text-end tabular-nums">{formatCurrency(s.openingBalance, currency)}</td>
                      <td className="px-3 py-2 text-end tabular-nums">{linkedCount}</td>
                      <td className="px-3 py-2 text-center"><StatusBadge status={s.status} /></td>
                      <td className="px-3 py-2 text-end">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(s);
                            setName(s.name);
                            setContactNumber(s.contactNumber);
                            setAddress(s.address);
                            setOpeningBalance(String(s.openingBalance));
                            setRemarks(s.remarks);
                            setStatus(s.status);
                            setModalOpen(true);
                          }}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? t('app', 'edit') : t('suppliers', 'addSupplier')} size="md">
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('suppliers', 'supplierName')} *</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('suppliers', 'contactNumber')}</label>
            <input type="text" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('suppliers', 'address')}</label>
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('suppliers', 'openingBalance')}</label>
              <input type="number" step="0.01" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'status')}</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]">
                <option value="active">{t('app', 'active')}</option>
                <option value="inactive">{t('app', 'inactive')}</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'remarks')}</label>
            <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">{t('app', 'save')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

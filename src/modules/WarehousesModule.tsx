import React, { useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import { Card, Modal, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { createWarehouse, createWarehouseLocation } from '../services/wmsStore';
import { formatNumber } from '../utils/formatters';

export const WarehousesModule: React.FC = () => {
  const { db, setDb, activeCompany, currentUser, t, notify } = useWms();
  const cid = activeCompany?.id ?? '';

  const [whOpen, setWhOpen] = useState(false);
  const [locOpen, setLocOpen] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [managerName, setManagerName] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  const [locWarehouseId, setLocWarehouseId] = useState('');
  const [locationType, setLocationType] = useState<'section' | 'rack' | 'shelf' | 'bin'>('rack');
  const [locCode, setLocCode] = useState('');
  const [locName, setLocName] = useState('');

  const warehouses = db.warehouses.filter((w) => w.companyId === cid);
  const locations = db.warehouseLocations.filter((l) => l.companyId === cid);

  const handleAddWarehouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !cid) return;
    try {
      const next = createWarehouse(db, currentUser, cid, {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        location: location.trim(),
        address: address.trim(),
        managerName: managerName.trim(),
        contactNumber: contactNumber.trim(),
        status: 'active',
      });
      setDb(next);
      setWhOpen(false);
      setCode('');
      setName('');
      setLocation('');
      setAddress('');
      setManagerName('');
      setContactNumber('');
      notify('success', t('app', 'successSaved'));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create warehouse');
    }
  };

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !cid) return;
    try {
      const next = createWarehouseLocation(db, currentUser, cid, {
        warehouseId: locWarehouseId,
        locationType,
        code: locCode.trim().toUpperCase(),
        name: locName.trim(),
        status: 'active',
      });
      setDb(next);
      setLocOpen(false);
      setLocCode('');
      setLocName('');
      notify('success', t('app', 'successSaved'));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to add location');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('warehouses', 'title')}
        subtitle={t('warehouses', 'subtitle')}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setLocWarehouseId(warehouses[0]?.id ?? '');
                setLocOpen(true);
              }}
              disabled={warehouses.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <MapPin className="h-3.5 w-3.5" />
              {t('warehouses', 'addLocation')}
            </button>
            <button
              type="button"
              onClick={() => setWhOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172d4f]"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('warehouses', 'addWarehouse')}
            </button>
          </>
        }
      />

      {warehouses.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-xs text-slate-400">
            No warehouses configured yet. Click "{t('warehouses', 'addWarehouse')}" to create Warehouse 01, Warehouse 02, etc.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {warehouses.map((wh) => {
            const whLocs = locations.filter((l) => l.warehouseId === wh.id);
            const whLots = db.stockLots.filter((l) => l.companyId === cid && l.warehouseId === wh.id);
            const availQty = whLots.reduce((s, l) => s + l.availableQty, 0);

            return (
              <Card
                key={wh.id}
                title={`${wh.code} — ${wh.name}`}
                subtitle={`${wh.location}${wh.managerName ? ` • Mgr: ${wh.managerName}` : ''}`}
                headerAction={<StatusBadge status={wh.status} />}
              >
                <div className="mb-3 grid grid-cols-3 gap-2 rounded-md bg-slate-50 p-2.5 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500">Available Stock</div>
                    <div className="font-semibold tabular-nums text-slate-900">{formatNumber(availQty)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Active Lots</div>
                    <div className="font-semibold tabular-nums text-slate-900">
                      {whLots.filter((l) => l.availableQty > 0).length}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Locations / Racks</div>
                    <div className="font-semibold tabular-nums text-slate-900">{whLocs.length}</div>
                  </div>
                </div>

                <div className="text-xs">
                  <div className="mb-1.5 font-medium text-slate-700">Storage Locations (Sections / Racks / Shelves / Bins)</div>
                  {whLocs.length === 0 ? (
                    <p className="text-slate-400">No internal racks/sections added yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {whLocs.map((loc) => {
                        const locQty = whLots
                          .filter((l) => l.locationId === loc.id)
                          .reduce((s, l) => s + l.availableQty, 0);
                        return (
                          <span
                            key={loc.id}
                            className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px]"
                          >
                            <span className="font-mono font-semibold text-[#0f1e36]">{loc.code}</span>
                            <span className="text-slate-600">{loc.name}</span>
                            <span className="rounded bg-slate-100 px-1 text-[10px] capitalize text-slate-500">
                              {loc.locationType}
                            </span>
                            {locQty > 0 && (
                              <span className="font-semibold text-emerald-700">({formatNumber(locQty)})</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={whOpen} onClose={() => setWhOpen(false)} title={t('warehouses', 'addWarehouse')} size="md">
        <form onSubmit={handleAddWarehouse} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('warehouses', 'code')} *</label>
              <input type="text" required placeholder="WH-01" value={code} onChange={(e) => setCode(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('warehouses', 'name')} *</label>
              <input type="text" required placeholder="Warehouse 01" value={name} onChange={(e) => setName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('warehouses', 'location')}</label>
            <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('warehouses', 'address')}</label>
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('warehouses', 'manager')}</label>
              <input type="text" value={managerName} onChange={(e) => setManagerName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('warehouses', 'contact')}</label>
              <input type="text" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setWhOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">{t('app', 'save')}</button>
          </div>
        </form>
      </Modal>

      <Modal open={locOpen} onClose={() => setLocOpen(false)} title={t('warehouses', 'addLocation')} size="md">
        <form onSubmit={handleAddLocation} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'warehouse')} *</label>
            <select required value={locWarehouseId} onChange={(e) => setLocWarehouseId(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]">
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('warehouses', 'locationType')}</label>
              <select value={locationType} onChange={(e) => setLocationType(e.target.value as 'section' | 'rack' | 'shelf' | 'bin')} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]">
                <option value="section">{t('warehouses', 'section')}</option>
                <option value="rack">{t('warehouses', 'rack')}</option>
                <option value="shelf">{t('warehouses', 'shelf')}</option>
                <option value="bin">{t('warehouses', 'bin')}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('warehouses', 'locationCode')} *</label>
              <input type="text" required placeholder="RACK-A" value={locCode} onChange={(e) => setLocCode(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('warehouses', 'locationName')} *</label>
            <input type="text" required placeholder="Rack A / Section 01" value={locName} onChange={(e) => setLocName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-[#0f1e36]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setLocOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700">{t('app', 'cancel')}</button>
            <button type="submit" className="rounded-md bg-[#0f1e36] px-4 py-2 text-xs font-medium text-white">{t('app', 'save')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

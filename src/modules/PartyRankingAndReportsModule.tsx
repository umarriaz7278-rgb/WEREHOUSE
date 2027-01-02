import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { Card, PageHeader } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { exportTableToExcel, exportTableToPdf, type ExportColumn } from '../services/exportService';
import { computePartyBalance } from '../services/wmsStore';
import { formatCurrency, formatDate, formatNumber, todayIsoDate } from '../utils/formatters';

export const PartyRankingModule: React.FC = () => {
  const { db, activeCompany, t } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const [periodMode, setPeriodMode] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState(todayIsoDate().slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(todayIsoDate().slice(0, 4));
  const [rankBy, setRankBy] = useState<'cartons' | 'containers' | 'revenue'>('cartons');

  const parties = db.parties.filter((p) => p.companyId === cid);

  const ranked = useMemo(() => {
    const prefix = periodMode === 'monthly' ? selectedMonth : selectedYear;

    return parties
      .map((party) => {
        const inwards = db.inwardReceipts.filter(
          (r) => r.companyId === cid && r.partyId === party.id && r.status === 'approved' && r.receivedAt.startsWith(prefix)
        );
        const dispatches = db.dispatchReceipts.filter(
          (d) => d.companyId === cid && d.partyId === party.id && d.status === 'approved' && d.dispatchedAt.startsWith(prefix)
        );
        const lots = db.stockLots.filter((l) => l.companyId === cid && l.partyId === party.id);

        const containers = inwards.length;
        const cartons = inwards.reduce((s, r) => s + r.totalQuantity, 0);
        const dispatchedQty = dispatches.reduce((s, d) => s + d.totalDispatchedQty, 0);
        const remainingStock = lots.reduce((s, l) => s + l.availableQty, 0);

        const ledgerInPeriod = db.partyLedgerEntries.filter(
          (e) => e.companyId === cid && e.partyId === party.id && e.entryDate.startsWith(prefix)
        );
        const revenue = ledgerInPeriod
          .filter((e) => e.transactionType !== 'opening_balance' && e.transactionType !== 'payment_received')
          .reduce((s, e) => s + e.debit, 0);
        const payments = ledgerInPeriod
          .filter((e) => e.transactionType === 'payment_received')
          .reduce((s, e) => s + e.credit, 0);
        const outstanding = computePartyBalance(db, cid, party.id).remainingBalance;

        return {
          partyId: party.id,
          partyCode: party.partyCode,
          partyName: party.name,
          containers,
          cartons,
          dispatchedQty,
          remainingStock,
          revenue,
          payments,
          outstanding,
        };
      })
      .sort((a, b) => {
        if (rankBy === 'containers') return b.containers - a.containers;
        if (rankBy === 'revenue') return b.revenue - a.revenue;
        return b.cartons - a.cartons;
      });
  }, [db, cid, parties, periodMode, selectedMonth, selectedYear, rankBy]);

  return (
    <div className="space-y-4">
      <PageHeader title={t('ranking', 'title')} subtitle={t('ranking', 'subtitle')} />

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('ranking', 'period')}</label>
            <select value={periodMode} onChange={(e) => setPeriodMode(e.target.value as 'monthly' | 'yearly')} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
              <option value="monthly">{t('ranking', 'monthly')}</option>
              <option value="yearly">{t('ranking', 'yearly')}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {periodMode === 'monthly' ? 'Month' : 'Year'}
            </label>
            {periodMode === 'monthly' ? (
              <input type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            ) : (
              <input type="number" min="2020" max="2040" value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('ranking', 'rankBy')}</label>
            <select value={rankBy} onChange={(e) => setRankBy(e.target.value as 'cartons' | 'containers' | 'revenue')} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
              <option value="cartons">{t('ranking', 'cartons')}</option>
              <option value="containers">{t('ranking', 'containers')}</option>
              <option value="revenue">{t('ranking', 'revenue')}</option>
            </select>
          </div>
        </div>
      </Card>

      <Card title="Top Parties Comparison">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={ranked.slice(0, 10)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="partyName" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="cartons" name="Cartons / Qty" fill="#0f1e36" />
              <Bar dataKey="dispatchedQty" name="Dispatched" fill="#059669" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-start font-medium">Rank</th>
                <th className="px-3 py-2 text-start font-medium">{t('inward', 'party')}</th>
                <th className="px-3 py-2 text-end font-medium">Containers</th>
                <th className="px-3 py-2 text-end font-medium">Received Qty</th>
                <th className="px-3 py-2 text-end font-medium">Dispatched</th>
                <th className="px-3 py-2 text-end font-medium">Remaining Stock</th>
                <th className="px-3 py-2 text-end font-medium">Service Charges</th>
                <th className="px-3 py-2 text-end font-medium">Payments</th>
                <th className="px-3 py-2 text-end font-medium">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ranked.map((r, i) => (
                <tr key={r.partyId}>
                  <td className="px-3 py-2 font-bold text-[#0f1e36]">#{i + 1}</td>
                  <td className="px-3 py-2 font-semibold text-slate-900">{r.partyCode} — {r.partyName}</td>
                  <td className="px-3 py-2 text-end tabular-nums">{r.containers}</td>
                  <td className="px-3 py-2 text-end tabular-nums">{formatNumber(r.cartons)}</td>
                  <td className="px-3 py-2 text-end tabular-nums">{formatNumber(r.dispatchedQty)}</td>
                  <td className="px-3 py-2 text-end tabular-nums text-emerald-700">{formatNumber(r.remainingStock)}</td>
                  <td className="px-3 py-2 text-end tabular-nums">{formatCurrency(r.revenue, currency)}</td>
                  <td className="px-3 py-2 text-end tabular-nums text-emerald-700">{formatCurrency(r.payments, currency)}</td>
                  <td className="px-3 py-2 text-end font-semibold tabular-nums">{formatCurrency(r.outstanding, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

const REPORT_TYPES = [
  { id: 'daily_inward', label: '1. Daily Inward Report' },
  { id: 'monthly_inward', label: '2. Monthly Inward Report' },
  { id: 'yearly_inward', label: '3. Yearly Inward Report' },
  { id: 'container_wise', label: '4. Container-wise Report' },
  { id: 'party_wise', label: '5. Party-wise Report' },
  { id: 'supplier_wise', label: '6. Supplier-wise Report' },
  { id: 'warehouse_stock', label: '7. Warehouse-wise Stock Report' },
  { id: 'item_stock', label: '8. Item-wise Stock Report' },
  { id: 'dispatch', label: '9. Goods Dispatch Report' },
  { id: 'remaining_stock', label: '10. Remaining Stock Report' },
  { id: 'inward_expense', label: '11. Inward Expense Report' },
  { id: 'outward_expense', label: '12. Outward Expense Report' },
  { id: 'storage_charges', label: '13. Storage Charges Report' },
  { id: 'party_ledger', label: '14. Party Ledger Report' },
  { id: 'payment_collection', label: '15. Payment Collection Report' },
  { id: 'outstanding_balance', label: '16. Outstanding Balance Report' },
  { id: 'income', label: '17. Income Report' },
  { id: 'business_expense', label: '18. Business Expense Report' },
  { id: 'profit_loss', label: '19. Profit and Loss Report' },
  { id: 'monthly_ranking', label: '20. Monthly Party Ranking' },
  { id: 'yearly_ranking', label: '21. Yearly Party Ranking' },
  { id: 'stock_transfer', label: '22. Stock Transfer Report' },
  { id: 'damaged_goods', label: '23. Damaged Goods Report' },
] as const;

type ReportId = (typeof REPORT_TYPES)[number]['id'];

export const ReportsModule: React.FC = () => {
  const { db, activeCompany, t } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';

  const [reportId, setReportId] = useState<ReportId>('daily_inward');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [partyFilter, setPartyFilter] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [search, setSearch] = useState('');

  const parties = db.parties.filter((p) => p.companyId === cid);
  const suppliers = db.suppliers.filter((s) => s.companyId === cid);
  const warehouses = db.warehouses.filter((w) => w.companyId === cid);

  const matchDate = (iso: string) => {
    const d = iso.slice(0, 10);
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    if (monthFilter && !d.startsWith(monthFilter)) return false;
    if (yearFilter && !d.startsWith(yearFilter)) return false;
    return true;
  };

  const { columns, rows, summaryText } = useMemo(() => {
    const pName = (id?: string) => parties.find((p) => p.id === id)?.name ?? '—';
    const wName = (id?: string) => warehouses.find((w) => w.id === id)?.name ?? '—';
    const q = search.trim().toLowerCase();

    const buildInwardRows = (onlyDate?: string) => {
      const cols: ExportColumn[] = [
        { header: 'Receipt #', key: 'receipt' },
        { header: 'Date', key: 'date' },
        { header: 'Party', key: 'party' },
        { header: 'Container', key: 'container' },
        { header: 'Vehicle', key: 'vehicle' },
        { header: 'Warehouse', key: 'wh' },
        { header: 'Qty', key: 'qty' },
        { header: 'Expenses', key: 'exp' },
      ];
      const list = db.inwardReceipts
        .filter((r) => r.companyId === cid && matchDate(r.receivedAt))
        .filter((r) => (!onlyDate ? true : r.receivedAt.startsWith(onlyDate)))
        .filter((r) => (!partyFilter ? true : r.partyId === partyFilter))
        .filter((r) => (!warehouseFilter ? true : r.primaryWarehouseId === warehouseFilter))
        .map((r) => ({
          receipt: r.receiptNumber,
          date: formatDate(r.receivedAt, activeCompany?.dateFormat),
          party: pName(r.partyId),
          container: r.containerNumber,
          vehicle: r.vehicleNumber,
          wh: wName(r.primaryWarehouseId),
          qty: r.totalQuantity,
          exp: r.totalExpenses,
        }));
      return { columns: cols, rows: list };
    };

    let res: { columns: ExportColumn[]; rows: Record<string, string | number>[]; summaryText?: string } = {
      columns: [],
      rows: [],
    };

    switch (reportId) {
      case 'daily_inward':
        res = buildInwardRows(fromDate || todayIsoDate());
        break;
      case 'monthly_inward':
        res = buildInwardRows(monthFilter || todayIsoDate().slice(0, 7));
        break;
      case 'yearly_inward':
        res = buildInwardRows(yearFilter || todayIsoDate().slice(0, 4));
        break;
      case 'container_wise':
        res = buildInwardRows();
        break;
      case 'party_wise':
        res = {
          columns: [
            { header: 'Party ID', key: 'code' },
            { header: 'Party Name', key: 'name' },
            { header: 'Containers', key: 'containers' },
            { header: 'Received Qty', key: 'received' },
            { header: 'Remaining Stock', key: 'avail' },
            { header: 'Total Billed', key: 'billed' },
            { header: 'Paid', key: 'paid' },
            { header: 'Balance', key: 'bal' },
          ],
          rows: parties
            .filter((p) => (!partyFilter ? true : p.id === partyFilter))
            .map((p) => {
              const bal = computePartyBalance(db, cid, p.id);
              const lots = db.stockLots.filter((l) => l.companyId === cid && l.partyId === p.id);
              return {
                code: p.partyCode,
                name: p.name,
                containers: db.inwardReceipts.filter((r) => r.companyId === cid && r.partyId === p.id).length,
                received: lots.reduce((s, l) => s + l.receivedQty, 0),
                avail: lots.reduce((s, l) => s + l.availableQty, 0),
                billed: bal.totalCharges,
                paid: bal.paymentsReceived,
                bal: bal.remainingBalance,
              };
            }),
        };
        break;
      case 'supplier_wise':
        res = {
          columns: [
            { header: 'Supplier ID', key: 'code' },
            { header: 'Supplier Name', key: 'name' },
            { header: 'Contact', key: 'contact' },
            { header: 'Linked Containers', key: 'containers' },
            { header: 'Total Qty Supplied', key: 'qty' },
          ],
          rows: suppliers.map((s) => {
            const inwards = db.inwardReceipts.filter((r) => r.companyId === cid && r.supplierId === s.id);
            return {
              code: s.supplierCode,
              name: s.name,
              contact: s.contactNumber,
              containers: inwards.length,
              qty: inwards.reduce((sum, r) => sum + r.totalQuantity, 0),
            };
          }),
        };
        break;
      case 'warehouse_stock':
        res = {
          columns: [
            { header: 'Code', key: 'code' },
            { header: 'Warehouse', key: 'name' },
            { header: 'Active Lots', key: 'lots' },
            { header: 'Received', key: 'rec' },
            { header: 'Dispatched', key: 'disp' },
            { header: 'Remaining', key: 'avail' },
          ],
          rows: warehouses
            .filter((w) => (!warehouseFilter ? true : w.id === warehouseFilter))
            .map((w) => {
              const lots = db.stockLots.filter((l) => l.companyId === cid && l.warehouseId === w.id);
              return {
                code: w.code,
                name: w.name,
                lots: lots.filter((l) => l.availableQty > 0).length,
                rec: lots.reduce((s, l) => s + l.receivedQty, 0),
                disp: lots.reduce((s, l) => s + l.dispatchedQty, 0),
                avail: lots.reduce((s, l) => s + l.availableQty, 0),
              };
            }),
        };
        break;
      case 'item_stock':
      case 'remaining_stock':
        res = {
          columns: [
            { header: 'Item Code', key: 'code' },
            { header: 'Item Name', key: 'item' },
            { header: 'Party', key: 'party' },
            { header: 'Container', key: 'container' },
            { header: 'Warehouse', key: 'wh' },
            { header: 'Received', key: 'rec' },
            { header: 'Dispatched', key: 'disp' },
            { header: 'Available', key: 'avail' },
            { header: 'Unit', key: 'unit' },
          ],
          rows: db.stockLots
            .filter((l) => l.companyId === cid)
            .filter((l) => (reportId === 'remaining_stock' ? l.availableQty > 0 : true))
            .filter((l) => (!partyFilter ? true : l.partyId === partyFilter))
            .filter((l) => (!warehouseFilter ? true : l.warehouseId === warehouseFilter))
            .map((l) => ({
              code: l.itemCode,
              item: l.itemName,
              party: pName(l.partyId),
              container: l.containerNumber,
              wh: wName(l.warehouseId),
              rec: l.receivedQty,
              disp: l.dispatchedQty,
              avail: l.availableQty,
              unit: l.unit,
            })),
        };
        break;
      case 'dispatch':
        res = {
          columns: [
            { header: 'Dispatch #', key: 'receipt' },
            { header: 'Date', key: 'date' },
            { header: 'Party', key: 'party' },
            { header: 'Dispatched To', key: 'dest' },
            { header: 'Inward Ref', key: 'inw' },
            { header: 'Container', key: 'container' },
            { header: 'Vehicle', key: 'vehicle' },
            { header: 'Dispatched Qty', key: 'qty' },
            { header: 'Loading Exp', key: 'exp' },
          ],
          rows: db.dispatchReceipts
            .filter((d) => d.companyId === cid && matchDate(d.dispatchedAt))
            .filter((d) => (!partyFilter ? true : d.partyId === partyFilter))
            .filter((d) => (!warehouseFilter ? true : d.warehouseId === warehouseFilter))
            .map((d) => ({
              receipt: d.receiptNumber,
              date: formatDate(d.dispatchedAt, activeCompany?.dateFormat),
              party: pName(d.partyId),
              dest: d.destinationCompany || '—',
              inw: d.inwardReceiptNumber,
              container: d.containerNumber,
              vehicle: d.vehicleNumber,
              qty: d.totalDispatchedQty,
              exp: d.totalExpenses,
            })),
        };
        break;
      case 'inward_expense':
        res = {
          columns: [
            { header: 'Inward #', key: 'receipt' },
            { header: 'Date', key: 'date' },
            { header: 'Party', key: 'party' },
            { header: 'Expense Name', key: 'name' },
            { header: 'Category', key: 'cat' },
            { header: 'Method', key: 'method' },
            { header: 'Amount', key: 'amt' },
          ],
          rows: db.inwardExpenses
            .filter((e) => e.companyId === cid)
            .map((e) => {
              const rec = db.inwardReceipts.find((r) => r.id === e.inwardReceiptId);
              return {
                receipt: rec?.receiptNumber ?? '—',
                date: formatDate(rec?.receivedAt, activeCompany?.dateFormat),
                party: pName(rec?.partyId),
                name: e.expenseName,
                cat: e.category,
                method: e.allocationMethod,
                amt: e.amount,
              };
            }),
        };
        break;
      case 'outward_expense':
        res = {
          columns: [
            { header: 'Dispatch #', key: 'receipt' },
            { header: 'Date', key: 'date' },
            { header: 'Party', key: 'party' },
            { header: 'Expense Name', key: 'name' },
            { header: 'Category', key: 'cat' },
            { header: 'Amount', key: 'amt' },
          ],
          rows: db.dispatchExpenses
            .filter((e) => e.companyId === cid)
            .map((e) => {
              const rec = db.dispatchReceipts.find((r) => r.id === e.dispatchReceiptId);
              return {
                receipt: rec?.receiptNumber ?? '—',
                date: formatDate(rec?.dispatchedAt, activeCompany?.dateFormat),
                party: pName(rec?.partyId),
                name: e.expenseName,
                cat: e.category,
                amt: e.amount,
              };
            }),
        };
        break;
      case 'storage_charges':
        res = {
          columns: [
            { header: 'Bill #', key: 'bill' },
            { header: 'Party', key: 'party' },
            { header: 'Method', key: 'method' },
            { header: 'Period', key: 'period' },
            { header: 'Days', key: 'days' },
            { header: 'Qty', key: 'qty' },
            { header: 'Amount', key: 'amt' },
          ],
          rows: db.storageBillingRecords
            .filter((b) => b.companyId === cid && (!partyFilter || b.partyId === partyFilter))
            .map((b) => ({
              bill: b.billNumber,
              party: pName(b.partyId),
              method: b.method.replace(/_/g, ' '),
              period: `${b.periodStart} to ${b.periodEnd}`,
              days: b.daysCount,
              qty: b.billedQuantity,
              amt: b.totalAmount,
            })),
        };
        break;
      case 'party_ledger':
        res = {
          columns: [
            { header: 'Date', key: 'date' },
            { header: 'Party', key: 'party' },
            { header: 'Receipt #', key: 'receipt' },
            { header: 'Type', key: 'type' },
            { header: 'Debit', key: 'debit' },
            { header: 'Credit', key: 'credit' },
          ],
          rows: db.partyLedgerEntries
            .filter((e) => e.companyId === cid && matchDate(e.entryDate) && (!partyFilter || e.partyId === partyFilter))
            .map((e) => ({
              date: formatDate(e.entryDate, activeCompany?.dateFormat),
              party: pName(e.partyId),
              receipt: e.receiptNumber,
              type: e.transactionType.replace(/_/g, ' '),
              debit: e.debit,
              credit: e.credit,
            })),
        };
        break;
      case 'payment_collection':
        res = {
          columns: [
            { header: 'Receipt #', key: 'receipt' },
            { header: 'Date', key: 'date' },
            { header: 'Party', key: 'party' },
            { header: 'Method', key: 'method' },
            { header: 'Reference', key: 'ref' },
            { header: 'Amount', key: 'amt' },
          ],
          rows: db.paymentReceipts
            .filter((p) => p.companyId === cid && matchDate(p.paymentDate) && (!partyFilter || p.partyId === partyFilter))
            .map((p) => ({
              receipt: p.receiptNumber,
              date: formatDate(p.paymentDate, activeCompany?.dateFormat),
              party: pName(p.partyId),
              method: p.paymentMethod.replace(/_/g, ' '),
              ref: p.transactionReference || '—',
              amt: p.amount,
            })),
        };
        break;
      case 'outstanding_balance':
        res = {
          columns: [
            { header: 'Party ID', key: 'code' },
            { header: 'Party Name', key: 'name' },
            { header: 'Mobile', key: 'mobile' },
            { header: 'Total Billed', key: 'billed' },
            { header: 'Payments', key: 'paid' },
            { header: 'Outstanding Balance', key: 'bal' },
          ],
          rows: parties
            .map((p) => {
              const bal = computePartyBalance(db, cid, p.id);
              return {
                code: p.partyCode,
                name: p.name,
                mobile: p.mobile,
                billed: bal.totalCharges,
                paid: bal.paymentsReceived,
                bal: bal.remainingBalance,
              };
            })
            .filter((r) => Number(r.bal) !== 0),
        };
        break;
      case 'income':
      case 'business_expense': {
        const target = reportId === 'income' ? 'income' : 'expense';
        res = {
          columns: [
            { header: 'Date', key: 'date' },
            { header: 'Category', key: 'cat' },
            { header: 'Description', key: 'desc' },
            { header: 'Ref #', key: 'ref' },
            { header: 'Amount', key: 'amt' },
          ],
          rows: db.incomeExpenseEntries
            .filter((e) => e.companyId === cid && !e.isAutoBilledService && e.entryType === target && matchDate(e.entryDate))
            .map((e) => ({
              date: formatDate(e.entryDate, activeCompany?.dateFormat),
              cat: e.category,
              desc: e.description,
              ref: e.referenceNumber || '—',
              amt: e.amount,
            })),
        };
        break;
      }
      case 'profit_loss': {
        const entries = db.incomeExpenseEntries.filter((e) => e.companyId === cid && !e.isAutoBilledService && matchDate(e.entryDate));
        const inc = entries.filter((e) => e.entryType === 'income').reduce((s, e) => s + e.amount, 0);
        const exp = entries.filter((e) => e.entryType === 'expense').reduce((s, e) => s + e.amount, 0);
        const catMap = new Map<string, { type: string; amount: number }>();
        for (const e of entries) {
          const k = `${e.entryType}:${e.category}`;
          const cur = catMap.get(k) ?? { type: e.entryType, amount: 0 };
          cur.amount += e.amount;
          catMap.set(k, cur);
        }
        res = {
          columns: [
            { header: 'Type', key: 'type' },
            { header: 'Category', key: 'cat' },
            { header: 'Amount', key: 'amt' },
          ],
          rows: Array.from(catMap.entries()).map(([k, v]) => ({
            type: v.type.toUpperCase(),
            cat: k.split(':')[1],
            amt: v.amount,
          })),
          summaryText: `Total Income: ${formatCurrency(inc, currency)} | Total Expenses: ${formatCurrency(exp, currency)} | Net Profit: ${formatCurrency(inc - exp, currency)}`,
        };
        break;
      }
      case 'monthly_ranking':
      case 'yearly_ranking': {
        const pref = reportId === 'monthly_ranking' ? monthFilter || todayIsoDate().slice(0, 7) : yearFilter || todayIsoDate().slice(0, 4);
        res = {
          columns: [
            { header: 'Rank', key: 'rank' },
            { header: 'Party', key: 'party' },
            { header: 'Containers', key: 'containers' },
            { header: 'Total Qty', key: 'qty' },
          ],
          rows: parties
            .map((p) => {
              const inw = db.inwardReceipts.filter((r) => r.companyId === cid && r.partyId === p.id && r.receivedAt.startsWith(pref));
              return {
                party: p.name,
                containers: inw.length,
                qty: inw.reduce((s, r) => s + r.totalQuantity, 0),
              };
            })
            .sort((a, b) => b.qty - a.qty)
            .map((r, i) => ({ rank: i + 1, ...r })),
        };
        break;
      }
      case 'stock_transfer':
        res = {
          columns: [
            { header: 'Transfer #', key: 'num' },
            { header: 'Date', key: 'date' },
            { header: 'Party', key: 'party' },
            { header: 'Item', key: 'item' },
            { header: 'From', key: 'from' },
            { header: 'To', key: 'to' },
            { header: 'Qty', key: 'qty' },
          ],
          rows: db.stockTransfers
            .filter((tr) => tr.companyId === cid && matchDate(tr.transferredAt))
            .map((tr) => ({
              num: tr.transferNumber,
              date: formatDate(tr.transferredAt, activeCompany?.dateFormat),
              party: pName(tr.partyId),
              item: tr.itemName,
              from: wName(tr.fromWarehouseId),
              to: wName(tr.toWarehouseId),
              qty: tr.quantity,
            })),
        };
        break;
      case 'damaged_goods':
        res = {
          columns: [
            { header: 'Adj #', key: 'num' },
            { header: 'Date', key: 'date' },
            { header: 'Type', key: 'type' },
            { header: 'Party', key: 'party' },
            { header: 'Item', key: 'item' },
            { header: 'Qty', key: 'qty' },
            { header: 'Reason', key: 'reason' },
          ],
          rows: db.stockAdjustments
            .filter((a) => a.companyId === cid && matchDate(a.adjustedAt))
            .map((a) => ({
              num: a.adjustmentNumber,
              date: formatDate(a.adjustedAt, activeCompany?.dateFormat),
              type: a.adjustmentType,
              party: pName(a.partyId),
              item: a.itemName,
              qty: a.quantity,
              reason: a.reason,
            })),
        };
        break;
    }

    if (q) {
      res.rows = res.rows.filter((row) =>
        Object.values(row).some((v) => String(v).toLowerCase().includes(q))
      );
    }
    return res;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportId, db, cid, fromDate, toDate, monthFilter, yearFilter, partyFilter, warehouseFilter, search]);

  const currentReportLabel = REPORT_TYPES.find((r) => r.id === reportId)?.label ?? 'Report';

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('reports', 'title')}
        subtitle={t('reports', 'subtitle')}
        actions={
          <div className="flex gap-2">
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
              <Printer className="h-3.5 w-3.5" /> {t('app', 'print')}
            </button>
            <button type="button" onClick={() => exportTableToExcel(currentReportLabel, columns, rows)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" /> {t('app', 'exportExcel')}
            </button>
            <button type="button" onClick={() => exportTableToPdf(activeCompany, currentReportLabel, summaryText || 'System Report', columns, rows)} className="inline-flex items-center gap-1.5 rounded-md bg-[#0f1e36] px-3 py-1.5 text-xs font-medium text-white">
              <FileDown className="h-3.5 w-3.5" /> {t('app', 'exportPdf')}
            </button>
          </div>
        }
      />

      <Card>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('reports', 'selectReport')}</label>
            <select value={reportId} onChange={(e) => setReportId(e.target.value as ReportId)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs font-medium">
              {REPORT_TYPES.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'party')}</label>
            <select value={partyFilter} onChange={(e) => setPartyFilter(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
              <option value="">All Parties</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('inward', 'warehouse')}</label>
            <select value={warehouseFilter} onChange={(e) => setWarehouseFilter(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs">
              <option value="">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">From Date</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">To Date</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Month</label>
            <input type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Year</label>
            <input type="number" min="2020" max="2040" placeholder="YYYY" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('app', 'search')}</label>
            <input type="text" placeholder="Filter table..." value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs" />
          </div>
        </div>
      </Card>

      {summaryText && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          {summaryText}
        </div>
      )}

      <Card title={currentReportLabel}>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                {columns.map((c) => (
                  <th key={c.key} className="px-3 py-2 text-start font-medium">{c.header}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="px-3 py-8 text-center text-slate-400">
                    {t('app', 'noResults')}
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={idx}>
                    {columns.map((c) => (
                      <td key={c.key} className="px-3 py-2 tabular-nums text-slate-700">
                        {String(row[c.key] ?? '—')}
                      </td>
                    ))}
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

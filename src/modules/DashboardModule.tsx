import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Award,
  Boxes,
  Building,
  Container,
  CreditCard,
  PackageCheck,
  Sparkles,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { Card, StatusBadge } from '../components/ui/Primitives';
import { useWms } from '../context/WmsContext';
import { computePartyBalance } from '../services/wmsStore';
import type { ModuleKey } from '../types/wms';
import { formatCurrency, formatDate, formatNumber, todayIsoDate } from '../utils/formatters';
import { PartyRankingModule } from './PartyRankingAndReportsModule';

const CHART_COLORS = [
  '#2563eb', // blue
  '#4f46e5', // indigo
  '#0d9488', // teal
  '#059669', // emerald
  '#d97706', // amber
  '#e11d48', // rose
  '#7c3aed', // violet
  '#0284c7', // sky
];

const BAR_GRADIENT_COLORS = [
  '#2563eb',
  '#4f46e5',
  '#0d9488',
  '#059669',
  '#0284c7',
  '#7c3aed',
  '#d97706',
  '#e11d48',
];

const WAREHOUSE_BAR_COLORS = [
  'from-blue-600 to-indigo-500',
  'from-teal-500 to-emerald-500',
  'from-violet-600 to-purple-500',
  'from-sky-500 to-cyan-500',
  'from-amber-500 to-orange-500',
];

const CustomChartTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur-sm">
      {label && <div className="mb-1 font-semibold text-slate-800">{label}</div>}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || '#2563eb' }}
              />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-slate-900">
              {typeof entry.value === 'number' ? formatNumber(entry.value) : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const DashboardModule: React.FC<{
  onNavigate: (m: ModuleKey, subTab?: string) => void;
}> = ({ onNavigate }) => {
  const { db, activeCompany, currentUser, t } = useWms();
  const cid = activeCompany?.id ?? '';
  const currency = activeCompany?.currency ?? 'PKR';
  const [dashTab, setDashTab] = useState<'overview' | 'ranking'>('overview');

  const stats = useMemo(() => {
    const warehouses = db.warehouses.filter((w) => w.companyId === cid);
    const parties = db.parties.filter((p) => p.companyId === cid);
    const inwards = db.inwardReceipts.filter((r) => r.companyId === cid && r.status === 'approved');
    const dispatches = db.dispatchReceipts.filter((d) => d.companyId === cid && d.status === 'approved');
    const lots = db.stockLots.filter((l) => l.companyId === cid);
    const payments = db.paymentReceipts.filter((p) => p.companyId === cid && p.status === 'approved');
    const finEntries = db.incomeExpenseEntries.filter((e) => e.companyId === cid && !e.isAutoBilledService);

    const today = todayIsoDate();
    const todayInwards = inwards.filter((r) => r.receivedAt.slice(0, 10) === today).length;
    const todayOutwards = dispatches.filter((d) => d.dispatchedAt.slice(0, 10) === today).length;

    const totalCartonsReceived = lots.reduce((s, l) => s + l.receivedQty, 0);
    const totalDispatched = lots.reduce((s, l) => s + l.dispatchedQty, 0);
    const totalRemainingStock = lots.reduce((s, l) => s + l.availableQty, 0);

    const uniqueContainers = new Set(inwards.map((r) => r.containerNumber)).size;
    const uniqueVehicles = new Set(inwards.map((r) => r.vehicleNumber)).size;

    const totalPaymentsReceived = payments.reduce((s, p) => s + p.amount, 0);
    const pendingPartyPayments = parties.reduce((sum, p) => {
      const bal = computePartyBalance(db, cid, p.id).remainingBalance;
      return sum + Math.max(0, bal);
    }, 0);

    const totalIncome = finEntries.filter((e) => e.entryType === 'income').reduce((s, e) => s + e.amount, 0);
    const totalExpenses = finEntries.filter((e) => e.entryType === 'expense').reduce((s, e) => s + e.amount, 0);

    // Warehouse-wise stock
    const warehouseStock = warehouses.map((w) => {
      const available = lots.filter((l) => l.warehouseId === w.id).reduce((s, l) => s + l.availableQty, 0);
      return { name: w.name, code: w.code, available };
    });

    // Monthly Inward vs Outward & Income vs Expense
    const monthlyMap = new Map<
      string,
      { month: string; inward: number; outward: number; income: number; expense: number }
    >();
    const ensureMonth = (ym: string) => {
      if (!monthlyMap.has(ym)) {
        monthlyMap.set(ym, { month: ym, inward: 0, outward: 0, income: 0, expense: 0 });
      }
      return monthlyMap.get(ym)!;
    };
    for (const r of inwards) {
      ensureMonth(r.receivedAt.slice(0, 7)).inward += r.totalQuantity;
    }
    for (const d of dispatches) {
      ensureMonth(d.dispatchedAt.slice(0, 7)).outward += d.totalDispatchedQty;
    }
    for (const f of finEntries) {
      const bucket = ensureMonth(f.entryDate.slice(0, 7));
      if (f.entryType === 'income') bucket.income += f.amount;
      else bucket.expense += f.amount;
    }
    const monthlySeries = Array.from(monthlyMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12);

    // Party-wise received & top parties
    const partyTotals = parties
      .map((p) => {
        const qty = lots.filter((l) => l.partyId === p.id).reduce((s, l) => s + l.receivedQty, 0);
        return { name: p.name, qty };
      })
      .filter((x) => x.qty > 0)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8);

    // Item-wise received
    const itemMap = new Map<string, number>();
    for (const l of lots) {
      itemMap.set(l.itemName, (itemMap.get(l.itemName) ?? 0) + l.receivedQty);
    }
    const itemSeries = Array.from(itemMap.entries())
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8);

    const recentActivities = db.activityLogs.filter((a) => a.companyId === cid).slice(0, 8);

    return {
      totalWarehouses: warehouses.length,
      totalParties: parties.length,
      totalContainers: uniqueContainers,
      totalVehicles: uniqueVehicles,
      totalCartonsReceived,
      totalDispatched,
      totalRemainingStock,
      todayInwards,
      todayOutwards,
      pendingPartyPayments,
      totalPaymentsReceived,
      totalIncome,
      totalExpenses,
      netProfit: totalIncome - totalExpenses,
      warehouseStock,
      monthlySeries,
      partyTotals,
      itemSeries,
      recentActivities,
      hasData: inwards.length > 0 || warehouses.length > 0 || parties.length > 0,
    };
  }, [db, cid]);

  const primaryKpis = [
    {
      label: t('dashboard', 'totalRemainingStock'),
      value: formatNumber(stats.totalRemainingStock),
      sub: `${formatNumber(stats.totalCartonsReceived)} ${t('dashboard', 'totalCartonsReceived').toLowerCase()}`,
      icon: Boxes,
      iconBg: 'bg-slate-100 text-[#0f1e36]',
      valueColor: 'text-slate-900',
      onClick: () => onNavigate('warehouses', 'stock'),
    },
    {
      label: t('dashboard', 'pendingPayments'),
      value: formatCurrency(stats.pendingPartyPayments, currency),
      sub: t('ledger', 'remainingBalance'),
      icon: CreditCard,
      iconBg: stats.pendingPartyPayments > 0 ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600',
      valueColor: stats.pendingPartyPayments > 0 ? 'text-rose-700' : 'text-slate-900',
      onClick: () => onNavigate('ledger', 'ledger'),
    },
    {
      label: t('dashboard', 'paymentsReceived'),
      value: formatCurrency(stats.totalPaymentsReceived, currency),
      sub: t('dashboard', 'warehouseIncome'),
      icon: TrendingUp,
      iconBg: 'bg-emerald-50 text-emerald-700',
      valueColor: 'text-emerald-700',
      onClick: () => onNavigate('ledger', 'payments'),
    },
    {
      label: t('dashboard', 'warehouseExpenses'),
      value: formatCurrency(stats.totalExpenses, currency),
      sub: t('dashboard', 'netProfit') + ': ' + formatCurrency(stats.netProfit, currency),
      icon: Wallet,
      iconBg: 'bg-slate-100 text-slate-700',
      valueColor: 'text-slate-900',
      onClick: () => onNavigate('ledger', 'finance'),
    },
  ];

  const opsMetrics = [
    {
      label: t('dashboard', 'totalWarehouses'),
      value: formatNumber(stats.totalWarehouses, 0),
      icon: Building,
      onClick: () => onNavigate('warehouses', 'setup'),
    },
    {
      label: t('dashboard', 'totalParties'),
      value: formatNumber(stats.totalParties, 0),
      icon: Users,
      onClick: () => onNavigate('parties'),
    },
    {
      label: t('dashboard', 'totalContainers'),
      value: formatNumber(stats.totalContainers, 0),
      icon: Container,
      onClick: () => onNavigate('inward'),
    },
    {
      label: t('dashboard', 'totalVehicles'),
      value: formatNumber(stats.totalVehicles, 0),
      icon: Truck,
      onClick: () => onNavigate('inward'),
    },
    {
      label: t('dashboard', 'totalCartonsReceived'),
      value: formatNumber(stats.totalCartonsReceived),
      icon: PackageCheck,
      onClick: () => onNavigate('warehouses', 'stock'),
    },
    {
      label: t('dashboard', 'totalDispatched'),
      value: formatNumber(stats.totalDispatched),
      icon: Truck,
      onClick: () => onNavigate('dispatch'),
    },
    {
      label: 'Today In / Out',
      value: `${stats.todayInwards} / ${stats.todayOutwards}`,
      icon: Sparkles,
      onClick: () => onNavigate('inward'),
    },
  ];

  const incomeExpenseTotal = Math.max(1, stats.totalIncome + stats.totalExpenses);
  const incomePercent = stats.totalIncome + stats.totalExpenses > 0 ? Math.round((stats.totalIncome / incomeExpenseTotal) * 100) : 50;
  const maxWarehouseStock = Math.max(1, ...stats.warehouseStock.map((w) => w.available));

  // Fallback label series so empty charts still look clean & informative
  const hasMonthly = stats.monthlySeries.length > 0;
  const chartMonthly = hasMonthly
    ? stats.monthlySeries
    : [
        { month: todayIsoDate().slice(0, 7), inward: 0, outward: 0, income: 0, expense: 0 },
      ];

  return (
    <div className="space-y-5">
      {/* Executive Hero Banner — Matching Stunweb Tech Warehouse Theme */}
      <div className="animate-fade-up relative overflow-hidden rounded-2xl bg-[#0a1628] p-5 text-white shadow-lg shadow-slate-900/15 sm:p-6">
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25"
          style={{ backgroundImage: "url('/warehouse-login-bg.jpg')" }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081221]/95 via-[#0f223d]/85 to-[#0b192e]/80" />

        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-0.5 text-[11px] font-medium text-sky-100 backdrop-blur-sm">
              <span className="animate-pulse-soft inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {t('app', 'welcome')}, {currentUser?.fullName || 'Admin'}
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              {t('dashboard', 'title')}
            </h1>
            <p className="mt-1 max-w-2xl text-xs text-slate-300/90">{t('dashboard', 'subtitle')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('inward')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#0f1e36] shadow-sm transition-all hover:bg-sky-50"
            >
              + {t('inward', 'newReceipt')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dispatch')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-all hover:bg-white/20"
            >
              + {t('dispatch', 'newDispatch')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ledger', 'payments')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-all hover:bg-white/20"
            >
              + {t('payments', 'recordPayment')}
            </button>
          </div>
        </div>
      </div>

      {/* Clean Segmented Tab Switcher */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1">
        <button
          type="button"
          onClick={() => setDashTab('overview')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-all ${
            dashTab === 'overview'
              ? 'bg-white text-[#0f1e36] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {t('dashboard', 'title')}
        </button>
        <button
          type="button"
          onClick={() => setDashTab('ranking')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-all ${
            dashTab === 'ranking'
              ? 'bg-white text-[#0f1e36] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          {t('ranking', 'title')}
        </button>
      </div>

      {dashTab === 'ranking' ? (
        <div className="animate-fade-up">
          <PartyRankingModule />
        </div>
      ) : (
        <>
          {!stats.hasData && (
            <div className="animate-fade-up rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{t('dashboard', 'emptyStateTitle')}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">{t('dashboard', 'emptyStateHint')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('warehouses', 'setup')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    1. {t('warehouses', 'addWarehouse')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('parties')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    2. {t('parties', 'addParty')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('inward')}
                    className="rounded-lg bg-[#0f1e36] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#172d4f]"
                  >
                    3. {t('inward', 'newReceipt')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Row 1: 4 Primary Executive KPIs (Clean, Calm, Enterprise Hierarchy) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {primaryKpis.map((kpi, idx) => {
              const Icon = kpi.icon;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={kpi.onClick}
                  style={{ animationDelay: `${idx * 40}ms` }}
                  className="animate-fade-up group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 text-start shadow-xs transition-all hover:border-slate-300 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${kpi.iconBg}`}>
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                  </div>
                  <div className={`mt-3 text-2xl font-bold tabular-nums tracking-tight ${kpi.valueColor}`}>
                    {kpi.value}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="truncate">{kpi.sub}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-colors group-hover:text-[#0f1e36]" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Row 2: Compact Operations Summary Strip */}
          <div className="animate-fade-up rounded-xl border border-slate-200/80 bg-white p-2 shadow-xs">
            <div className="grid grid-cols-2 divide-slate-100 sm:grid-cols-4 lg:grid-cols-7 lg:divide-x">
              {opsMetrics.map((m, idx) => {
                const Icon = m.icon;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={m.onClick}
                    className="flex flex-col items-start rounded-lg px-3.5 py-2.5 text-start transition-colors hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <Icon className="h-3.5 w-3.5 text-slate-400" />
                      <span className="truncate">{m.label}</span>
                    </span>
                    <span className="mt-1 text-base font-bold tabular-nums text-slate-900">{m.value}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 3: Sleek Midnight Navy Balance Card + Warehouse Stock Distribution */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="animate-fade-up flex flex-col justify-between rounded-xl bg-gradient-to-br from-[#0f1e36] via-[#152a4a] to-[#0b1629] p-5 text-white shadow-md shadow-slate-900/15 lg:col-span-1">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-sky-200/90">{t('dashboard', 'netProfit')}</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
                    <TrendingUp className="h-4 w-4 text-sky-300" />
                  </div>
                </div>
                <div className={`mt-3 text-3xl font-bold tabular-nums tracking-tight ${stats.netProfit < 0 ? 'text-rose-300' : 'text-white'}`}>
                  {formatCurrency(stats.netProfit, currency)}
                </div>
              </div>

              <div>
                <div className="mt-5">
                  <div className="mb-1.5 flex justify-between text-[11px] text-slate-300">
                    <span>Income ({incomePercent}%)</span>
                    <span>Expense ({100 - incomePercent}%)</span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="animate-bar-grow h-full bg-sky-400"
                      style={{ width: `${incomePercent}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 space-y-2 border-t border-white/10 pt-3.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">{t('dashboard', 'warehouseIncome')}</span>
                    <span className="font-semibold tabular-nums text-emerald-300">{formatCurrency(stats.totalIncome, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-300">{t('dashboard', 'warehouseExpenses')}</span>
                    <span className="font-semibold tabular-nums text-slate-100">{formatCurrency(stats.totalExpenses, currency)}</span>
                  </div>
                </div>
              </div>
            </div>

            <Card
              title={t('dashboard', 'stockByWarehouse')}
              subtitle="Animated live capacity distribution across warehouses"
              className="animate-fade-up lg:col-span-2"
            >
              {stats.warehouseStock.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">No warehouses created yet.</p>
              ) : (
                <div className="space-y-3.5">
                  {stats.warehouseStock.map((w, idx) => {
                    const pct =
                      stats.totalRemainingStock > 0
                        ? Math.max(4, Math.round((w.available / maxWarehouseStock) * 100))
                        : 0;
                    const grad = WAREHOUSE_BAR_COLORS[idx % WAREHOUSE_BAR_COLORS.length];
                    return (
                      <div key={w.code} className="group">
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                              {w.code}
                            </span>
                            <span className="font-semibold text-slate-800 group-hover:text-blue-700">
                              {w.name}
                            </span>
                          </div>
                          <span className="font-bold tabular-nums text-slate-900">
                            {formatNumber(w.available)} units
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`animate-bar-grow h-full rounded-full bg-gradient-to-r ${grad} transition-all duration-500`}
                            style={{ width: `${pct}%`, animationDelay: `${idx * 100}ms` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Rich Colorful Recharts Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card
              title={t('dashboard', 'monthlyInwardOutward')}
              subtitle="Smooth area comparison of goods entering vs leaving"
              className="animate-fade-up"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartMonthly} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="inwardGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="outwardGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area
                      type="monotone"
                      dataKey="inward"
                      name="Inward"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      fill="url(#inwardGrad)"
                      animationDuration={900}
                    />
                    <Area
                      type="monotone"
                      dataKey="outward"
                      name="Outward"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fill="url(#outwardGrad)"
                      animationDuration={1100}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              title={t('dashboard', 'monthlyIncomeExpense')}
              subtitle="Warehouse service revenue vs operating expenses"
              className="animate-fade-up"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartMonthly} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#e11d48" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#e11d48" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area
                      type="monotone"
                      dataKey="income"
                      name="Income"
                      stroke="#059669"
                      strokeWidth={2.5}
                      fill="url(#incomeGrad)"
                      animationDuration={950}
                    />
                    <Area
                      type="monotone"
                      dataKey="expense"
                      name="Expenses"
                      stroke="#e11d48"
                      strokeWidth={2.5}
                      fill="url(#expenseGrad)"
                      animationDuration={1150}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              title={t('dashboard', 'partyWiseReceived')}
              subtitle="Top parties ranked by stored goods volume"
              className="animate-fade-up"
            >
              <div className="h-72">
                {stats.partyTotals.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-400">
                    <Users className="mb-2 h-8 w-8 text-indigo-300" />
                    <span>Add a Container Inward receipt to populate party volume bars</span>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.partyTotals} layout="vertical" margin={{ left: 8, right: 18 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={115}
                        tick={{ fontSize: 11, fill: '#334155' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<CustomChartTooltip />} />
                      <Bar dataKey="qty" name="Qty Received" radius={[0, 6, 6, 0]} animationDuration={900}>
                        {stats.partyTotals.map((_, i) => (
                          <Cell key={i} fill={BAR_GRADIENT_COLORS[i % BAR_GRADIENT_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card
              title={t('dashboard', 'itemWiseReceived')}
              subtitle="Modern donut breakdown by item category"
              className="animate-fade-up"
            >
              <div className="relative h-72">
                {stats.itemSeries.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-400">
                    <Boxes className="mb-2 h-8 w-8 text-teal-300" />
                    <span>Stored items distribution will appear here automatically</span>
                  </div>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats.itemSeries}
                          dataKey="qty"
                          nameKey="name"
                          cx="50%"
                          cy="48%"
                          innerRadius={58}
                          outerRadius={92}
                          paddingAngle={3}
                          animationDuration={950}
                        >
                          {stats.itemSeries.map((_, i) => (
                            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} stroke="none" />
                          ))}
                        </Pie>
                        <Tooltip content={<CustomChartTooltip />} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-7">
                      <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                        Total
                      </span>
                      <span className="text-lg font-bold tabular-nums text-slate-800">
                        {formatNumber(stats.totalCartonsReceived)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </Card>
          </div>

          {/* Recent Activities */}
          <Card title={t('dashboard', 'recentActivities')} className="animate-fade-up">
            {stats.recentActivities.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">No recent activity recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="py-2 text-start font-medium">{t('activity', 'timestamp')}</th>
                      <th className="py-2 text-start font-medium">{t('activity', 'user')}</th>
                      <th className="py-2 text-start font-medium">{t('activity', 'module')}</th>
                      <th className="py-2 text-start font-medium">{t('activity', 'action')}</th>
                      <th className="py-2 text-start font-medium">{t('activity', 'details')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.recentActivities.map((act) => (
                      <tr key={act.id} className="transition-colors hover:bg-indigo-50/40">
                        <td className="whitespace-nowrap py-2.5 text-slate-500">
                          {formatDate(act.createdAt, activeCompany?.dateFormat, true)}
                        </td>
                        <td className="py-2.5 font-semibold text-slate-800">{act.username}</td>
                        <td className="py-2.5">
                          <StatusBadge status={act.module} variant="neutral" />
                        </td>
                        <td className="py-2.5 font-mono text-[11px] text-indigo-700">{act.action}</td>
                        <td className="py-2.5 text-slate-600">{act.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
};

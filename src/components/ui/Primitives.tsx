import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { AlertTriangle, CheckCircle2, Lock, Search, X, XCircle } from 'lucide-react';
import { useWms } from '../../context/WmsContext';
import type { ModuleKey } from '../../types/wms';

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="animate-fade-up mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex items-start gap-3">
      <div className="mt-1 h-8 w-1 rounded-full bg-gradient-to-b from-blue-600 via-indigo-600 to-teal-500" />
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const Card: React.FC<{
  title?: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, headerAction, children, className = '' }) => (
  <div
    className={`card-glass overflow-hidden rounded-xl border border-slate-200/80 shadow-sm transition-shadow duration-200 hover:shadow-md ${className}`}
  >
    {(title || headerAction) && (
      <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-indigo-50/30 px-4 py-3">
        <div>
          {title && <h2 className="text-sm font-semibold text-slate-800">{title}</h2>}
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {headerAction && <div>{headerAction}</div>}
      </div>
    )}
    <div className="p-4">{children}</div>
  </div>
);

export const StatusBadge: React.FC<{
  status: string;
  variant?: 'success' | 'warning' | 'danger' | 'neutral' | 'navy';
}> = ({ status, variant }) => {
  const autoVariant =
    variant ??
    (status === 'active' || status === 'approved'
      ? 'success'
      : status === 'pending' || status === 'inactive'
      ? 'warning'
      : status === 'suspended' || status === 'expired' || status === 'cancelled' || status === 'damaged'
      ? 'danger'
      : 'neutral');

  const classes: Record<string, string> = {
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200/90',
    warning: 'bg-amber-50 text-amber-700 border-amber-200/90',
    danger: 'bg-rose-50 text-rose-700 border-rose-200/90',
    navy: 'bg-indigo-600 text-white border-indigo-600',
    neutral: 'bg-blue-50 text-blue-700 border-blue-200/80',
  };

  const dots: Record<string, string> = {
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
    navy: 'bg-white',
    neutral: 'bg-blue-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${classes[autoVariant]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dots[autoVariant]}`} />
      {status.replace(/_/g, ' ')}
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}> = ({ open, onClose, title, size = 'lg', children }) => {
  if (!open) return null;
  const maxWidth =
    size === 'md' ? 'max-w-lg' : size === 'xl' ? 'max-w-5xl' : 'max-w-3xl';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
      <div className={`max-h-[92vh] w-full ${maxWidth} flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC = () => {
  const { confirmState, closeConfirm, t } = useWms();
  if (!confirmState) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <div
            className={`rounded-lg p-2 ${
              confirmState.danger ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-slate-900">{confirmState.title}</h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{confirmState.message}</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={closeConfirm}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {t('app', 'cancel')}
          </button>
          <button
            type="button"
            onClick={async () => {
              await confirmState.onConfirm();
              closeConfirm();
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium text-white ${
              confirmState.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#0f1e36] hover:bg-[#172d4f]'
            }`}
          >
            {confirmState.confirmLabel ?? t('app', 'confirm')}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useWms();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 end-4 z-[70] flex w-80 flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs shadow-lg ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : toast.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span className="flex-1 leading-relaxed">{toast.text}</span>
          <button type="button" onClick={() => dismissToast(toast.id)} className="text-slate-400 hover:text-slate-700">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

export const SearchableSelect: React.FC<{
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}> = ({ options, value, onChange, placeholder = 'Select...', disabled = false }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selected = options.find((o) => o.value === value);
  const filtered = options.filter(
    (o) =>
      o.label.toLowerCase().includes(query.toLowerCase()) ||
      (o.sublabel && o.sublabel.toLowerCase().includes(query.toLowerCase()))
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((p) => !p)}
        className="flex h-9 w-full items-center justify-between rounded-md border border-slate-300 bg-white px-3 text-start text-xs text-slate-800 hover:border-slate-400 disabled:bg-slate-100"
      >
        <span className="truncate">{selected ? selected.label : <span className="text-slate-400">{placeholder}</span>}</span>
        <span className="ms-2 text-[10px] text-slate-400">▼</span>
      </button>
      {open && (
        <div className="absolute z-40 mt-1 w-full rounded-md border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center border-b border-slate-100 px-2.5 py-1.5">
            <Search className="me-1.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter..."
              autoFocus
              className="w-full text-xs outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400">No matches</div>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`flex w-full flex-col px-3 py-1.5 text-start text-xs hover:bg-slate-50 ${
                    opt.value === value ? 'bg-slate-100 font-semibold text-slate-900' : 'text-slate-700'
                  }`}
                >
                  <span>{opt.label}</span>
                  {opt.sublabel && <span className="text-[10px] text-slate-400">{opt.sublabel}</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const PageLockGate: React.FC<{
  moduleKey: ModuleKey;
  children: React.ReactNode;
}> = ({ moduleKey, children }) => {
  const { isModuleLocked, unlockModule, t, notify } = useWms();
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(false);

  if (!isModuleLocked(moduleKey)) {
    return <>{children}</>;
  }

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    const ok = await unlockModule(moduleKey, password);
    setChecking(false);
    if (!ok) {
      notify('error', t('auth', 'invalidCredentials'));
      return;
    }
    setPassword('');
    notify('success', `${t('nav', moduleKey)} unlocked.`);
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <form
        onSubmit={handleUnlock}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-[#0f1e36]">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">
          {t('nav', moduleKey)} — {t('app', 'locked')}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          This module is protected by Page Security. Enter the module password to access it.
        </p>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter page password"
          className="mt-4 h-9 w-full rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-[#0f1e36]"
        />
        <button
          type="submit"
          disabled={checking}
          className="mt-3 h-9 w-full rounded-md bg-[#0f1e36] text-xs font-medium text-white hover:bg-[#172d4f] disabled:opacity-60"
        >
          {t('app', 'unlock')}
        </button>
      </form>
    </div>
  );
};

export const BarcodeSvg: React.FC<{ value: string; height?: number }> = ({ value, height = 38 }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        width: 1.4,
        height,
        displayValue: true,
        fontSize: 11,
        margin: 4,
      });
    } catch {
      // Fallback if unsupported characters
    }
  }, [value, height]);
  return <svg ref={svgRef} className="max-w-full" />;
};

export const QrCodeImg: React.FC<{ value: string; size?: number }> = ({ value, size = 96 }) => {
  const [dataUrl, setDataUrl] = useState('');
  useEffect(() => {
    if (!value) return;
    QRCode.toDataURL(value, { width: size, margin: 1 })
      .then(setDataUrl)
      .catch(() => setDataUrl(''));
  }, [value, size]);

  if (!dataUrl) return null;
  return <img src={dataUrl} alt={value} width={size} height={size} className="rounded border border-slate-200" />;
};

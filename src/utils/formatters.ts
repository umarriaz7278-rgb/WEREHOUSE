export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Math.random().toString(36).slice(2, 11) + '-' + Date.now().toString(36);
}

export function formatCurrency(amount: number, currency = 'PKR'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return `${currency} ${safeAmount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function formatDate(
  isoDate: string | undefined,
  format: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' = 'YYYY-MM-DD',
  includeTime = false
): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  let dateStr = `${yyyy}-${mm}-${dd}`;
  if (format === 'DD/MM/YYYY') dateStr = `${dd}/${mm}/${yyyy}`;
  if (format === 'MM/DD/YYYY') dateStr = `${mm}/${dd}/${yyyy}`;
  if (!includeTime) return dateStr;
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dateStr} ${hh}:${min}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function nowIsoDateTimeLocal(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export function nextSequentialCode(prefix: string, existingCodes: string[], includeYear = true): string {
  const year = new Date().getFullYear();
  const fullPrefix = includeYear ? `${prefix}-${year}-` : `${prefix}-`;
  let maxNum = 0;
  for (const code of existingCodes) {
    if (code.startsWith(fullPrefix)) {
      const tail = Number.parseInt(code.slice(fullPrefix.length), 10);
      if (!Number.isNaN(tail) && tail > maxNum) maxNum = tail;
    }
  }
  return `${fullPrefix}${String(maxNum + 1).padStart(4, '0')}`;
}

export function daysBetweenInclusive(startDate: string, endDate: string): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const ms = end.getTime() - start.getTime();
  const days = Math.floor(ms / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(0, days);
}

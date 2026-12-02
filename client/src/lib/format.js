const CURRENCY = import.meta.env.VITE_CURRENCY || 'USD';

const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: CURRENCY });
export const formatMoney = (n) => money.format(Number(n) || 0);

// Dates from the API are UTC midnight; format them in UTC so they never shift a day.
export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

export const dateInput = (iso) => (iso ? String(iso).slice(0, 10) : '');
export const todayStr = () => new Date().toISOString().slice(0, 10);
export const monthLabel = (month, year) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const pctText = (v) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${v}%`);

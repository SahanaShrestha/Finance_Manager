import { prisma } from './db.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const idParam = (req) => {
  const n = Number(req.params.id);
  if (!Number.isInteger(n)) throw new HttpError(400, 'Invalid id');
  return n;
};

export const num = (v) => Number(v ?? 0);
export const r2 = (n) => Math.round(n * 100) / 100;

// All dates are handled in UTC so "2026-12-02" never shifts across time zones.
export const monthRange = (year, month) => ({
  gte: new Date(Date.UTC(year, month - 1, 1)),
  lt: new Date(Date.UTC(year, month, 1)),
});

export const currentMonthYear = () => {
  const d = new Date();
  return { month: d.getUTCMonth() + 1, year: d.getUTCFullYear() };
};

export const parseMonthYear = (q) => {
  const cur = currentMonthYear();
  const month = Number(q.month) || cur.month;
  const year = Number(q.year) || cur.year;
  if (month < 1 || month > 12) throw new HttpError(400, 'month must be 1-12');
  return { month, year };
};

export const todayUTC = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};

export async function assertCategory(categoryId, type) {
  const c = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!c) throw new HttpError(400, 'Category does not exist');
  if (c.type !== type) throw new HttpError(400, `"${c.name}" is an ${c.type} category`);
  return c;
}

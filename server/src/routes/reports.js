import { Router } from 'express';
import { prisma } from '../db.js';
import { asyncHandler, currentMonthYear, parseMonthYear, monthRange, num, r2 } from '../utils.js';

const r = Router();

async function totals(dateFilter) {
  const rows = await prisma.transaction.groupBy({ by: ['type'], where: { date: dateFilter }, _sum: { amount: true } });
  const income = r2(num(rows.find((x) => x.type === 'income')?._sum.amount));
  const expenses = r2(num(rows.find((x) => x.type === 'expense')?._sum.amount));
  return { income, expenses, net: r2(income - expenses) };
}

async function breakdown(year, month, type = 'expense') {
  const rows = await prisma.transaction.groupBy({
    by: ['categoryId'], where: { type, date: monthRange(year, month) }, _sum: { amount: true },
  });
  const cats = await prisma.category.findMany({ where: { id: { in: rows.map((x) => x.categoryId) } } });
  const total = r2(rows.reduce((s, x) => s + num(x._sum.amount), 0));
  const items = rows
    .map((x) => {
      const c = cats.find((c) => c.id === x.categoryId);
      const amount = r2(num(x._sum.amount));
      return { categoryId: x.categoryId, name: c.name, color: c.color, amount, percent: total ? r2((amount / total) * 100) : 0 };
    })
    .sort((a, b) => b.amount - a.amount);
  return { total, items };
}

const pct = (cur, prev) => (prev === 0 ? null : r2(((cur - prev) / prev) * 100));

r.get('/monthly', asyncHandler(async (req, res) => {
  const { month, year } = parseMonthYear(req.query);
  const pm = month === 1 ? 12 : month - 1;
  const py = month === 1 ? year - 1 : year;
  const [cur, prev, all, exp] = await Promise.all([
    totals(monthRange(year, month)),
    totals(monthRange(py, pm)),
    totals(undefined),
    breakdown(year, month, 'expense'),
  ]);
  res.json({
    month, year,
    ...cur,
    savingsRate: cur.income > 0 ? r2((cur.net / cur.income) * 100) : 0,
    balance: all.net, // all-time income - expenses
    previous: { month: pm, year: py, ...prev },
    change: { income: pct(cur.income, prev.income), expenses: pct(cur.expenses, prev.expenses), net: pct(cur.net, prev.net) },
    topCategory: exp.items[0] ?? null,
  });
}));

r.get('/categories', asyncHandler(async (req, res) => {
  const { month, year } = parseMonthYear(req.query);
  const type = req.query.type === 'income' ? 'income' : 'expense';
  res.json({ month, year, type, ...(await breakdown(year, month, type)) });
}));

r.get('/trend', asyncHandler(async (req, res) => {
  const n = Math.min(Math.max(Number(req.query.months) || 6, 1), 24);
  const now = currentMonthYear();
  const months = [];
  for (let i = n - 1; i >= 0; i--) months.push(new Date(Date.UTC(now.year, now.month - 1 - i, 1)));
  const data = await Promise.all(months.map(async (d) => {
    const year = d.getUTCFullYear(), month = d.getUTCMonth() + 1;
    return {
      year, month,
      label: d.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      ...(await totals(monthRange(year, month))),
    };
  }));
  res.json(data);
}));

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

r.get('/export', asyncHandler(async (req, res) => {
  const { month, year } = parseMonthYear(req.query);
  const rows = await prisma.transaction.findMany({
    where: { date: monthRange(year, month) }, include: { category: true }, orderBy: [{ date: 'asc' }, { id: 'asc' }],
  });
  const lines = [['Date', 'Type', 'Category', 'Amount', 'Notes'].join(',')];
  for (const t of rows) {
    lines.push([t.date.toISOString().slice(0, 10), t.type, t.category.name, num(t.amount).toFixed(2), t.notes].map(csvCell).join(','));
  }
  const mm = String(month).padStart(2, '0');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="report-${year}-${mm}.csv"`);
  res.send(lines.join('\n'));
}));

export default r;

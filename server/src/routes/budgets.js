import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, HttpError, idParam, assertCategory, currentMonthYear, parseMonthYear, monthRange, num, r2 } from '../utils.js';

const r = Router();

const createSchema = z.object({
  categoryId: z.coerce.number().int(),
  amount: z.coerce.number().positive('Budget must be greater than 0'),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

/**
 * "Budgets reset automatically each month":
 * Spending is always computed per calendar month, so spent resets to 0 on the 1st.
 * The first time a new month is viewed with no budgets, last month's budget amounts are copied forward.
 */
async function carryOver(month, year) {
  const cur = currentMonthYear();
  if (month !== cur.month || year !== cur.year) return;
  if (await prisma.budget.count({ where: { month, year } })) return;
  const pm = month === 1 ? 12 : month - 1;
  const py = month === 1 ? year - 1 : year;
  const prev = await prisma.budget.findMany({ where: { month: pm, year: py } });
  if (prev.length) {
    await prisma.budget.createMany({
      data: prev.map((b) => ({ categoryId: b.categoryId, amount: b.amount, month, year })),
      skipDuplicates: true,
    });
  }
}

async function buildSummary(month, year) {
  await carryOver(month, year);
  const [budgets, spentRows] = await Promise.all([
    prisma.budget.findMany({ where: { month, year }, include: { category: true }, orderBy: { category: { name: 'asc' } } }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { type: 'expense', date: monthRange(year, month) },
      _sum: { amount: true },
    }),
  ]);
  const statusOf = (p) => (p > 100 ? 'red' : p >= 80 ? 'orange' : 'green');
  const items = budgets.map((b) => {
    const spent = r2(num(spentRows.find((s) => s.categoryId === b.categoryId)?._sum.amount));
    const budget = num(b.amount);
    const percent = budget ? r2((spent / budget) * 100) : 0;
    return {
      id: b.id, categoryId: b.categoryId, category: b.category.name, color: b.category.color,
      budget, spent, remaining: r2(budget - spent), percent, status: statusOf(percent),
    };
  });
  const totalBudget = r2(items.reduce((s, i) => s + i.budget, 0));
  const totalSpent = r2(items.reduce((s, i) => s + i.spent, 0));
  const percent = totalBudget ? r2((totalSpent / totalBudget) * 100) : 0;
  return { month, year, totalBudget, totalSpent, percent, status: statusOf(percent), items };
}

r.get('/summary', asyncHandler(async (req, res) => {
  const { month, year } = parseMonthYear(req.query);
  res.json(await buildSummary(month, year));
}));

r.get('/', asyncHandler(async (req, res) => {
  const { month, year } = parseMonthYear(req.query);
  await carryOver(month, year);
  res.json(await prisma.budget.findMany({ where: { month, year }, include: { category: true }, orderBy: { id: 'asc' } }));
}));

// Creates a budget, or updates the amount if one already exists for that category + month.
r.post('/', asyncHandler(async (req, res) => {
  const b = createSchema.parse(req.body);
  const cur = currentMonthYear();
  const month = b.month ?? cur.month;
  const year = b.year ?? cur.year;
  await assertCategory(b.categoryId, 'expense');
  const budget = await prisma.budget.upsert({
    where: { categoryId_month_year: { categoryId: b.categoryId, month, year } },
    update: { amount: b.amount },
    create: { categoryId: b.categoryId, amount: b.amount, month, year },
    include: { category: true },
  });
  res.status(201).json(budget);
}));

r.put('/:id', asyncHandler(async (req, res) => {
  const { amount } = z.object({ amount: z.coerce.number().positive() }).parse(req.body);
  res.json(await prisma.budget.update({ where: { id: idParam(req) }, data: { amount }, include: { category: true } }));
}));

r.delete('/:id', asyncHandler(async (req, res) => {
  await prisma.budget.delete({ where: { id: idParam(req) } });
  res.status(204).end();
}));

export default r;

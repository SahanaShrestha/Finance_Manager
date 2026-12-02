import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, idParam, assertCategory } from '../utils.js';
import { processRecurring } from '../jobs/recurring.js';

const r = Router();

const schema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  type: z.enum(['income', 'expense']),
  categoryId: z.coerce.number().int(),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  nextDueDate: z.coerce.date(),
  notes: z.string().trim().max(300).nullish(),
  active: z.boolean().optional(),
});

r.get('/', asyncHandler(async (req, res) => {
  res.json(await prisma.recurringTransaction.findMany({ include: { category: true }, orderBy: { nextDueDate: 'asc' } }));
}));

r.post('/run', asyncHandler(async (req, res) => {
  res.json({ created: await processRecurring() });
}));

r.post('/', asyncHandler(async (req, res) => {
  const b = schema.parse(req.body);
  await assertCategory(b.categoryId, b.type);
  res.status(201).json(await prisma.recurringTransaction.create({ data: { ...b, notes: b.notes || null }, include: { category: true } }));
}));

r.put('/:id', asyncHandler(async (req, res) => {
  const b = schema.partial().parse(req.body);
  if (b.categoryId && b.type) await assertCategory(b.categoryId, b.type);
  res.json(await prisma.recurringTransaction.update({ where: { id: idParam(req) }, data: b, include: { category: true } }));
}));

r.delete('/:id', asyncHandler(async (req, res) => {
  await prisma.recurringTransaction.delete({ where: { id: idParam(req) } });
  res.status(204).end();
}));

export default r;

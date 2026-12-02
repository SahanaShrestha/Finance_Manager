import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, HttpError, idParam, assertCategory } from '../utils.js';

const r = Router();

const bodySchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than 0').max(999999999),
  type: z.enum(['income', 'expense']),
  categoryId: z.coerce.number().int(),
  date: z.coerce.date(),
  notes: z.string().trim().max(500).nullish(),
});

const listSchema = z.object({
  type: z.enum(['income', 'expense']).optional(),
  categoryId: z.coerce.number().int().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

r.get('/', asyncHandler(async (req, res) => {
  const q = listSchema.parse(req.query);
  const where = {};
  if (q.type) where.type = q.type;
  if (q.categoryId) where.categoryId = q.categoryId;
  if (q.from || q.to) where.date = { ...(q.from && { gte: q.from }), ...(q.to && { lte: q.to }) };
  if (q.search) where.notes = { contains: q.search, mode: 'insensitive' };

  const [total, data] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.findMany({
      where,
      include: { category: true },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
  ]);
  res.json({ data, page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) });
}));

r.post('/', asyncHandler(async (req, res) => {
  const b = bodySchema.parse(req.body);
  await assertCategory(b.categoryId, b.type);
  const tx = await prisma.transaction.create({ data: { ...b, notes: b.notes || null }, include: { category: true } });
  res.status(201).json(tx);
}));

r.put('/:id', asyncHandler(async (req, res) => {
  const b = bodySchema.parse(req.body);
  await assertCategory(b.categoryId, b.type);
  const tx = await prisma.transaction.update({
    where: { id: idParam(req) },
    data: { ...b, notes: b.notes || null },
    include: { category: true },
  });
  res.json(tx);
}));

r.delete('/:id', asyncHandler(async (req, res) => {
  await prisma.transaction.delete({ where: { id: idParam(req) } });
  res.status(204).end();
}));

export default r;

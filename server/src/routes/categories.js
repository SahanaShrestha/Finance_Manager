import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, HttpError, idParam } from '../utils.js';

const r = Router();

const createSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(50),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a hex value like #22c55e').default('#6366f1'),
  type: z.enum(['income', 'expense']),
});
const updateSchema = createSchema.pick({ name: true, color: true }).partial();

r.get('/', asyncHandler(async (req, res) => {
  const where = req.query.type ? { type: z.enum(['income', 'expense']).parse(req.query.type) } : {};
  const cats = await prisma.category.findMany({
    where,
    orderBy: [{ type: 'asc' }, { isDefault: 'desc' }, { name: 'asc' }],
    include: { _count: { select: { transactions: true } } },
  });
  res.json(cats);
}));

r.post('/', asyncHandler(async (req, res) => {
  const data = createSchema.parse(req.body);
  res.status(201).json(await prisma.category.create({ data }));
}));

r.put('/:id', asyncHandler(async (req, res) => {
  const data = updateSchema.parse(req.body);
  res.json(await prisma.category.update({ where: { id: idParam(req) }, data }));
}));

// Deleting a category that has transactions requires ?force=true.
// Its transactions are moved to the default "Other" category of the same type.
r.delete('/:id', asyncHandler(async (req, res) => {
  const id = idParam(req);
  const cat = await prisma.category.findUnique({ where: { id } });
  if (!cat) throw new HttpError(404, 'Category not found');
  if (cat.isDefault) throw new HttpError(400, 'Default categories cannot be deleted');

  const count = await prisma.transaction.count({ where: { categoryId: id } });
  if (count > 0 && req.query.force !== 'true') {
    return res.status(409).json({
      error: `This category has ${count} transaction(s). They will be moved to "Other" if you continue.`,
      transactionCount: count,
      requiresConfirmation: true,
    });
  }

  await prisma.$transaction(async (tx) => {
    if (count > 0) {
      const fallback = await tx.category.findFirst({ where: { name: 'Other', type: cat.type, isDefault: true } });
      if (!fallback) throw new HttpError(500, 'Default "Other" category is missing. Run the seed script.');
      await tx.transaction.updateMany({ where: { categoryId: id }, data: { categoryId: fallback.id } });
    }
    await tx.category.delete({ where: { id } }); // budgets + recurring rules cascade
  });
  res.status(204).end();
}));

export default r;

import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { asyncHandler, HttpError, idParam, num, r2, todayUTC } from '../utils.js';

const r = Router();

const goalSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  targetAmount: z.coerce.number().positive('Target must be greater than 0'),
  deadline: z.coerce.date(),
});
const updateSchema = goalSchema.partial().extend({ completed: z.boolean().optional() });
const contributeSchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  date: z.coerce.date().optional(),
  notes: z.string().trim().max(300).nullish(),
});

const present = (g) => {
  const target = num(g.targetAmount);
  const saved = num(g.savedAmount);
  const daysRemaining = Math.ceil((g.deadline.getTime() - todayUTC().getTime()) / 86400000);
  return {
    ...g,
    targetAmount: target,
    savedAmount: saved,
    percent: target ? Math.min(100, r2((saved / target) * 100)) : 0,
    remainingAmount: Math.max(0, r2(target - saved)),
    daysRemaining,
  };
};

r.get('/', asyncHandler(async (req, res) => {
  const goals = await prisma.savingsGoal.findMany({ orderBy: [{ completed: 'asc' }, { deadline: 'asc' }] });
  res.json(goals.map(present));
}));

r.post('/', asyncHandler(async (req, res) => {
  const data = goalSchema.parse(req.body);
  res.status(201).json(present(await prisma.savingsGoal.create({ data })));
}));

r.put('/:id', asyncHandler(async (req, res) => {
  const data = updateSchema.parse(req.body);
  res.json(present(await prisma.savingsGoal.update({ where: { id: idParam(req) }, data })));
}));

r.delete('/:id', asyncHandler(async (req, res) => {
  await prisma.savingsGoal.delete({ where: { id: idParam(req) } }); // contributions cascade
  res.status(204).end();
}));

r.post('/:id/contribute', asyncHandler(async (req, res) => {
  const id = idParam(req);
  const b = contributeSchema.parse(req.body);
  const goal = await prisma.savingsGoal.findUnique({ where: { id } });
  if (!goal) throw new HttpError(404, 'Goal not found');
  if (goal.completed) throw new HttpError(400, 'This goal is already completed');

  const updated = await prisma.$transaction(async (tx) => {
    await tx.goalContribution.create({ data: { goalId: id, amount: b.amount, date: b.date ?? new Date(), notes: b.notes || null } });
    const g = await tx.savingsGoal.update({ where: { id }, data: { savedAmount: { increment: b.amount } } });
    if (num(g.savedAmount) >= num(g.targetAmount)) {
      return tx.savingsGoal.update({ where: { id }, data: { completed: true } });
    }
    return g;
  });
  res.status(201).json(present(updated));
}));

export default r;

import cron from 'node-cron';
import { prisma } from '../db.js';
import { todayUTC } from '../utils.js';

export function addInterval(date, frequency) {
  const d = new Date(date);
  if (frequency === 'daily') d.setUTCDate(d.getUTCDate() + 1);
  else if (frequency === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
  else if (frequency === 'monthly') d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d;
}

// Creates a real transaction for every recurring rule that is due (catches up on missed days too).
export async function processRecurring() {
  const today = todayUTC();
  const due = await prisma.recurringTransaction.findMany({ where: { active: true, nextDueDate: { lte: today } } });
  let created = 0;
  for (const rule of due) {
    let next = rule.nextDueDate;
    while (next <= today) {
      await prisma.transaction.create({
        data: { amount: rule.amount, type: rule.type, categoryId: rule.categoryId, date: next, notes: rule.notes, isRecurring: true },
      });
      next = addInterval(next, rule.frequency);
      created++;
    }
    await prisma.recurringTransaction.update({ where: { id: rule.id }, data: { nextDueDate: next } });
  }
  return created;
}

export function startRecurringJob() {
  processRecurring()
    .then((n) => n && console.log(`[recurring] created ${n} transaction(s) on startup`))
    .catch((e) => console.error('[recurring] startup run failed', e));
  cron.schedule('5 0 * * *', () => {
    processRecurring().then((n) => console.log(`[recurring] created ${n} transaction(s)`)).catch(console.error);
  });
}

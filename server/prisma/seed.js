import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const defaults = [
  ...[
    ['Food', '#f97316'], ['Transport', '#3b82f6'], ['Entertainment', '#a855f7'],
    ['Health', '#ef4444'], ['Shopping', '#ec4899'], ['Utilities', '#eab308'], ['Other', '#64748b'],
  ].map(([name, color]) => ({ name, color, type: 'expense' })),
  ...[
    ['Salary', '#22c55e'], ['Freelance', '#14b8a6'], ['Business', '#06b6d4'], ['Other', '#64748b'],
  ].map(([name, color]) => ({ name, color, type: 'income' })),
];

async function main() {
  for (const c of defaults) {
    await prisma.category.upsert({
      where: { name_type: { name: c.name, type: c.type } },
      update: {},
      create: { ...c, isDefault: true },
    });
  }
  console.log(`Seeded ${defaults.length} default categories`);

  if (process.argv.includes('--sample')) {
    const cats = await prisma.category.findMany();
    const exp = cats.filter((c) => c.type === 'expense');
    const salary = cats.find((c) => c.name === 'Salary');
    const now = new Date();
    const rows = [];
    for (let m = 5; m >= 0; m--) {
      const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1));
      rows.push({ amount: 3000, type: 'income', categoryId: salary.id, date: base, notes: 'Monthly salary' });
      for (let i = 0; i < 14; i++) {
        const c = exp[Math.floor(Math.random() * exp.length)];
        const day = 1 + Math.floor(Math.random() * 27);
        if (m === 0 && day > now.getUTCDate()) continue;
        rows.push({
          amount: Math.round((5 + Math.random() * 95) * 100) / 100,
          type: 'expense', categoryId: c.id,
          date: new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), day)),
          notes: `${c.name} purchase`,
        });
      }
    }
    await prisma.transaction.createMany({ data: rows });
    const month = now.getUTCMonth() + 1, year = now.getUTCFullYear();
    for (const [name, amount] of [['Food', 400], ['Transport', 150], ['Entertainment', 100], ['Shopping', 200]]) {
      const c = exp.find((x) => x.name === name);
      await prisma.budget.upsert({
        where: { categoryId_month_year: { categoryId: c.id, month, year } },
        update: { amount }, create: { categoryId: c.id, amount, month, year },
      });
    }
    console.log(`Added ${rows.length} sample transactions + budgets`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());

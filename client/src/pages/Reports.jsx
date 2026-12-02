import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend } from 'recharts';
import { Download, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loading, ErrorBox, Empty, PageHeader } from '@/components/StateViews';
import { api } from '@/lib/api';
import { formatMoney, monthLabel, pctText } from '@/lib/format';

const now = new Date();
const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

function Stat({ title, value, sub, tone }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{title}</p>
        <p className={`mt-1 text-2xl font-semibold ${tone ?? ''}`}>{value}</p>
        {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export default function Reports() {
  const [ym, setYm] = useState(defaultMonth);
  const [year, month] = ym.split('-').map(Number);
  const q = `?month=${month}&year=${year}`;
  const exportCsv = () =>
    api.download(`/reports/export${q}`, `report-${ym}.csv`).catch((e) => toast.error(e.message));

  const monthly = useQuery({ queryKey: ['reports', 'monthly', ym], queryFn: () => api.get('/reports/monthly' + q) });
  const cats = useQuery({ queryKey: ['reports', 'categories', ym], queryFn: () => api.get('/reports/categories' + q) });
  const trend = useQuery({ queryKey: ['reports', 'trend'], queryFn: () => api.get('/reports/trend?months=6') });

  const header = (
    <PageHeader title="Reports & Analytics" description={monthLabel(month, year)}>
      <Input type="month" value={ym} max={defaultMonth} onChange={(e) => e.target.value && setYm(e.target.value)} className="w-44" />
      <Button variant="outline" onClick={exportCsv}><Download className="size-4" /> Export CSV</Button>
    </PageHeader>
  );

  const failed = [monthly, cats, trend].find((x) => x.error);
  if (failed) return <>{header}<ErrorBox error={failed.error} /></>;
  if ([monthly, cats, trend].some((x) => x.isLoading)) return <>{header}<Loading rows={4} /></>;

  const m = monthly.data;
  const change = (v, goodWhenUp) => v === null ? 'No data last month' : `${pctText(v)} vs ${monthLabel(m.previous.month, m.previous.year)}`;

  return (
    <>
      {header}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat title="Total income" value={formatMoney(m.income)} sub={change(m.change.income)} tone="text-green-600" />
        <Stat title="Total expenses" value={formatMoney(m.expenses)} sub={change(m.change.expenses)} tone="text-red-600" />
        <Stat title="Net savings" value={formatMoney(m.net)} sub={change(m.change.net)} tone={m.net < 0 ? 'text-red-600' : ''} />
        <Stat title="Savings rate" value={`${m.savingsRate}%`} sub="net ÷ income" />
      </div>

      {m.topCategory && (
        <Card className="mt-4 border-orange-300 bg-orange-50 dark:bg-orange-950/20">
          <CardContent className="flex items-center gap-3 p-4">
            <Trophy className="size-6 text-orange-500" />
            <p className="text-sm">
              Highest spending: <strong>{m.topCategory.name}</strong> — {formatMoney(m.topCategory.amount)} ({m.topCategory.percent}% of expenses)
            </p>
          </CardContent>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Category breakdown</CardTitle></CardHeader>
          <CardContent>
            {cats.data.items.length === 0 ? <Empty>No expenses this month.</Empty> : (
              <>
                <div className="h-64">
                  <ResponsiveContainer>
                    <BarChart data={cats.data.items} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis type="number" fontSize={12} />
                      <YAxis type="category" dataKey="name" fontSize={12} width={90} />
                      <Tooltip formatter={(v) => formatMoney(v)} />
                      <Bar dataKey="amount" radius={4}>
                        {cats.data.items.map((c) => <Cell key={c.categoryId} fill={c.color} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-4 divide-y text-sm">
                  {cats.data.items.map((c) => (
                    <li key={c.categoryId} className="flex justify-between py-2">
                      <span className="flex items-center gap-2"><span className="size-3 rounded-full" style={{ background: c.color }} />{c.name}</span>
                      <span>{formatMoney(c.amount)} <span className="text-muted-foreground">({c.percent}%)</span></span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Last 6 months</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={trend.data}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis fontSize={12} width={60} />
                  <Tooltip formatter={(v) => formatMoney(v)} />
                  <Legend />
                  <Bar dataKey="income" fill="#22c55e" radius={4} />
                  <Bar dataKey="expenses" fill="#ef4444" radius={4} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

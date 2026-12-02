import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import { Wallet, TrendingUp, TrendingDown, PiggyBank } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Loading, ErrorBox, Empty, PageHeader, statusClass } from '@/components/StateViews';
import { api } from '@/lib/api';
import { formatMoney, formatDate, monthLabel } from '@/lib/format';

function Stat({ title, value, icon: Icon, tone }) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className={`mt-1 text-2xl font-semibold ${tone ?? ''}`}>{value}</p>
        </div>
        <Icon className="size-8 text-muted-foreground/60" />
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const monthly = useQuery({ queryKey: ['reports', 'monthly'], queryFn: () => api.get('/reports/monthly') });
  const cats = useQuery({ queryKey: ['reports', 'categories'], queryFn: () => api.get('/reports/categories') });
  const trend = useQuery({ queryKey: ['reports', 'trend'], queryFn: () => api.get('/reports/trend?months=6') });
  const budgets = useQuery({ queryKey: ['budgets', 'summary'], queryFn: () => api.get('/budgets/summary') });
  const recent = useQuery({ queryKey: ['transactions', 'recent'], queryFn: () => api.get('/transactions?limit=5') });

  const queries = [monthly, cats, trend, budgets, recent];
  const failed = queries.find((q) => q.error);
  if (failed) return <ErrorBox error={failed.error} />;
  if (queries.some((q) => q.isLoading)) return <Loading rows={5} />;

  const m = monthly.data;
  return (
    <>
      <PageHeader title="Dashboard" description={monthLabel(m.month, m.year)} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat title="Total balance" value={formatMoney(m.balance)} icon={Wallet} tone={m.balance < 0 ? 'text-red-600' : ''} />
        <Stat title="Income this month" value={formatMoney(m.income)} icon={TrendingUp} tone="text-green-600" />
        <Stat title="Expenses this month" value={formatMoney(m.expenses)} icon={TrendingDown} tone="text-red-600" />
        <Stat title="Net savings" value={formatMoney(m.net)} icon={PiggyBank} tone={m.net < 0 ? 'text-red-600' : ''} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Spending by category</CardTitle></CardHeader>
          <CardContent>
            {cats.data.items.length === 0 ? <Empty>No expenses this month.</Empty> : (
              <div className="h-64">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={cats.data.items} dataKey="amount" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                      {cats.data.items.map((c) => <Cell key={c.categoryId} fill={c.color} />)}
                    </Pie>
                    <Tooltip formatter={(v) => formatMoney(v)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Income vs expenses (6 months)</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer>
                <LineChart data={trend.data}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis fontSize={12} width={60} />
                  <Tooltip formatter={(v) => formatMoney(v)} />
                  <Legend />
                  <Line type="monotone" dataKey="income" stroke="#22c55e" strokeWidth={2} />
                  <Line type="monotone" dataKey="expenses" stroke="#ef4444" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Budget usage</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {budgets.data.items.length === 0 ? (
              <Empty>No budgets set. <Link to="/budgets" className="underline">Create one</Link></Empty>
            ) : (
              <>
                <div>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium">Overall</span>
                    <span>{formatMoney(budgets.data.totalSpent)} / {formatMoney(budgets.data.totalBudget)}</span>
                  </div>
                  <Progress value={Math.min(100, budgets.data.percent)} className={statusClass[budgets.data.status]} />
                </div>
                {budgets.data.items.map((b) => (
                  <div key={b.id}>
                    <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                      <span>{b.category}</span><span>{b.percent}%</span>
                    </div>
                    <Progress value={Math.min(100, b.percent)} className={`h-1.5 ${statusClass[b.status]}`} />
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent transactions</CardTitle></CardHeader>
          <CardContent>
            {recent.data.data.length === 0 ? <Empty>No transactions yet.</Empty> : (
              <ul className="divide-y">
                {recent.data.data.map((t) => (
                  <li key={t.id} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                      <span className="size-3 rounded-full" style={{ background: t.category.color }} />
                      <div>
                        <p className="text-sm font-medium">{t.notes || t.category.name}</p>
                        <p className="text-xs text-muted-foreground">{t.category.name} · {formatDate(t.date)}</p>
                      </div>
                    </div>
                    <span className={t.type === 'income' ? 'font-medium text-green-600' : 'font-medium text-red-600'}>
                      {t.type === 'income' ? '+' : '-'}{formatMoney(t.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

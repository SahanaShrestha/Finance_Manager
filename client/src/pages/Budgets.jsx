import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loading, ErrorBox, Empty, PageHeader, Field, statusClass } from '@/components/StateViews';
import { api } from '@/lib/api';
import { useCategories } from '@/lib/hooks';
import { formatMoney, monthLabel } from '@/lib/format';

const statusText = { green: 'On track', orange: 'Near limit', red: 'Over budget' };

export default function Budgets() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['budgets', 'summary'], queryFn: () => api.get('/budgets/summary') });
  const { data: cats = [] } = useCategories('expense');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ categoryId: '', amount: '' });
  const [editingId, setEditingId] = useState(null);

  const openDialog = (item) => {
    setEditingId(item?.id ?? null);
    setForm(item ? { categoryId: String(item.categoryId), amount: String(item.budget) } : { categoryId: '', amount: '' });
    setOpen(true);
  };

  const save = useMutation({
    mutationFn: () => api.post('/budgets', { categoryId: Number(form.categoryId), amount: Number(form.amount) }),
    onSuccess: () => { qc.invalidateQueries(); toast.success('Budget saved'); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id) => api.del(`/budgets/${id}`),
    onSuccess: () => { qc.invalidateQueries(); toast.success('Budget removed'); },
    onError: (e) => toast.error(e.message),
  });

  const submit = (e) => {
    e.preventDefault();
    if (!form.categoryId) return toast.error('Select a category');
    if (!(Number(form.amount) > 0)) return toast.error('Enter an amount greater than 0');
    save.mutate();
  };

  if (error) return <ErrorBox error={error} />;
  if (isLoading) return <Loading />;

  return (
    <>
      <PageHeader title="Budgets" description={`${monthLabel(data.month, data.year)} · budgets carry over to each new month automatically`}>
        <Button onClick={() => openDialog()}><Plus className="size-4" /> Set budget</Button>
      </PageHeader>

      {data.items.length > 0 && (
        <Card className="mb-6">
          <CardContent className="p-5">
            <div className="mb-2 flex justify-between text-sm">
              <span className="font-medium">Total</span>
              <span>{formatMoney(data.totalSpent)} of {formatMoney(data.totalBudget)} ({data.percent}%)</span>
            </div>
            <Progress value={Math.min(100, data.percent)} className={`h-3 ${statusClass[data.status]}`} />
          </CardContent>
        </Card>
      )}

      {data.items.length === 0 ? <Empty>No budgets yet. Set a monthly budget for a category.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.items.map((b) => (
            <Card key={b.id}>
              <CardHeader className="flex-row items-center justify-between pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <span className="size-3 rounded-full" style={{ background: b.color }} />{b.category}
                </CardTitle>
                <div>
                  <Button size="icon" variant="ghost" onClick={() => openDialog(b)} aria-label="Edit"><Pencil className="size-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => remove.mutate(b.id)} aria-label="Delete"><Trash2 className="size-4 text-destructive" /></Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <Progress value={Math.min(100, b.percent)} className={`h-2.5 ${statusClass[b.status]}`} />
                <div className="flex justify-between text-sm">
                  <span>{formatMoney(b.spent)} / {formatMoney(b.budget)}</span>
                  <Badge variant={b.status === 'red' ? 'destructive' : 'secondary'}>{b.percent}% · {statusText[b.status]}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {b.remaining >= 0 ? `${formatMoney(b.remaining)} remaining` : `${formatMoney(-b.remaining)} over budget`}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingId ? 'Edit budget' : 'Set budget'}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Category">
              <Select value={form.categoryId} onValueChange={(v) => setForm({ ...form, categoryId: v })} disabled={!!editingId}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select expense category" /></SelectTrigger>
                <SelectContent>{cats.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Monthly budget">
              <Input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={save.isPending}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

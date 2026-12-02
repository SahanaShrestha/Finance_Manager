import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Trash2, Play, Pause } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loading, ErrorBox, Empty, PageHeader, Field } from '@/components/StateViews';
import { api } from '@/lib/api';
import { useCategories } from '@/lib/hooks';
import { formatMoney, formatDate, todayStr } from '@/lib/format';

const blank = () => ({ type: 'expense', amount: '', categoryId: '', frequency: 'monthly', nextDueDate: todayStr(), notes: '' });

export default function Recurring() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['recurring'], queryFn: () => api.get('/recurring') });
  const { data: cats = [] } = useCategories();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank());

  const done = (msg) => () => { qc.invalidateQueries(); toast.success(msg); };
  const onError = (e) => toast.error(e.message);

  const create = useMutation({
    mutationFn: () => api.post('/recurring', { ...form, amount: Number(form.amount), categoryId: Number(form.categoryId), notes: form.notes || null }),
    onSuccess: () => { done('Recurring transaction created')(); setOpen(false); },
    onError,
  });
  const toggle = useMutation({ mutationFn: (r) => api.put(`/recurring/${r.id}`, { active: !r.active }), onSuccess: done('Updated'), onError });
  const remove = useMutation({ mutationFn: (id) => api.del(`/recurring/${id}`), onSuccess: done('Deleted'), onError });
  const run = useMutation({
    mutationFn: () => api.post('/recurring/run'),
    onSuccess: (r) => { qc.invalidateQueries(); toast.success(`${r.created} transaction(s) created`); },
    onError,
  });

  const submit = (e) => {
    e.preventDefault();
    if (!(Number(form.amount) > 0)) return toast.error('Enter an amount greater than 0');
    if (!form.categoryId) return toast.error('Select a category');
    if (!form.nextDueDate) return toast.error('Pick the next due date');
    create.mutate();
  };

  if (error) return <ErrorBox error={error} />;
  if (isLoading) return <Loading />;

  return (
    <>
      <PageHeader title="Recurring Transactions" description="Rent, salary, subscriptions — created automatically on their due date">
        <Button variant="outline" onClick={() => run.mutate()} disabled={run.isPending}>Run due now</Button>
        <Button onClick={() => { setForm(blank()); setOpen(true); }}><Plus className="size-4" /> New</Button>
      </PageHeader>

      {data.length === 0 ? <Empty>No recurring transactions yet.</Empty> : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Description</TableHead><TableHead>Category</TableHead><TableHead>Frequency</TableHead>
                <TableHead>Next due</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((r) => (
                <TableRow key={r.id} className={r.active ? '' : 'opacity-50'}>
                  <TableCell>{r.notes || '—'} {!r.active && <Badge variant="secondary">paused</Badge>}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="gap-1.5"><span className="size-2 rounded-full" style={{ background: r.category.color }} />{r.category.name}</Badge>
                  </TableCell>
                  <TableCell className="capitalize">{r.frequency}</TableCell>
                  <TableCell>{formatDate(r.nextDueDate)}</TableCell>
                  <TableCell className={`text-right font-medium ${r.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                    {r.type === 'income' ? '+' : '-'}{formatMoney(r.amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => toggle.mutate(r)} aria-label={r.active ? 'Pause' : 'Resume'}>
                      {r.active ? <Pause className="size-4" /> : <Play className="size-4" />}
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => remove.mutate(r.id)} aria-label="Delete"><Trash2 className="size-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New recurring transaction</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {['expense', 'income'].map((t) => (
                <Button key={t} type="button" variant={form.type === t ? 'default' : 'outline'} onClick={() => setForm({ ...form, type: t, categoryId: '' })}>
                  {t === 'expense' ? 'Expense' : 'Income'}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Amount"><Input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
              <Field label="Next due date"><Input type="date" value={form.nextDueDate} onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Category">
                <Select value={form.categoryId} onValueChange={(v) => setForm({ ...form, categoryId: v })}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{cats.filter((c) => c.type === form.type).map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Frequency">
                <Select value={form.frequency} onValueChange={(v) => setForm({ ...form, frequency: v })}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {['daily', 'weekly', 'monthly', 'yearly'].map((f) => <SelectItem key={f} value={f} className="capitalize">{f}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field label="Description"><Input value={form.notes} maxLength={300} placeholder="e.g. Rent" onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

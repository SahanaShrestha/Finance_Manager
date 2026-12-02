import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Trash2, CheckCircle2, HandCoins } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loading, ErrorBox, Empty, PageHeader, Field } from '@/components/StateViews';
import { api } from '@/lib/api';
import { formatMoney, formatDate } from '@/lib/format';

export default function Goals() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['goals'], queryFn: () => api.get('/goals') });
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', targetAmount: '', deadline: '' });
  const [contrib, setContrib] = useState(null); // goal being funded
  const [amount, setAmount] = useState('');

  const done = (msg) => () => { qc.invalidateQueries(); toast.success(msg); };
  const onError = (e) => toast.error(e.message);

  const create = useMutation({
    mutationFn: () => api.post('/goals', { ...form, targetAmount: Number(form.targetAmount) }),
    onSuccess: () => { done('Goal created')(); setCreateOpen(false); setForm({ name: '', targetAmount: '', deadline: '' }); },
    onError,
  });
  const contribute = useMutation({
    mutationFn: () => api.post(`/goals/${contrib.id}/contribute`, { amount: Number(amount) }),
    onSuccess: (g) => { done(g.completed ? '🎉 Goal reached!' : 'Contribution added')(); setContrib(null); setAmount(''); },
    onError,
  });
  const complete = useMutation({ mutationFn: (id) => api.put(`/goals/${id}`, { completed: true }), onSuccess: done('Goal marked completed'), onError });
  const remove = useMutation({ mutationFn: (id) => api.del(`/goals/${id}`), onSuccess: done('Goal deleted'), onError });

  const submitCreate = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('Name is required');
    if (!(Number(form.targetAmount) > 0)) return toast.error('Target must be greater than 0');
    if (!form.deadline) return toast.error('Pick a deadline');
    create.mutate();
  };
  const submitContrib = (e) => {
    e.preventDefault();
    if (!(Number(amount) > 0)) return toast.error('Enter an amount greater than 0');
    contribute.mutate();
  };

  if (error) return <ErrorBox error={error} />;
  if (isLoading) return <Loading />;

  const daysText = (g) => g.daysRemaining < 0 ? `${-g.daysRemaining} days overdue` : g.daysRemaining === 0 ? 'Due today' : `${g.daysRemaining} days left`;

  return (
    <>
      <PageHeader title="Savings Goals" description="Save toward the things that matter">
        <Button onClick={() => setCreateOpen(true)}><Plus className="size-4" /> New goal</Button>
      </PageHeader>

      {data.length === 0 ? <Empty>No goals yet. Create one to start saving.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((g) => (
            <Card key={g.id} className={g.completed ? 'opacity-75' : ''}>
              <CardHeader className="flex-row items-start justify-between pb-2">
                <div>
                  <CardTitle className="text-base">{g.name}</CardTitle>
                  <p className="text-xs text-muted-foreground">Deadline {formatDate(g.deadline)}</p>
                </div>
                {g.completed
                  ? <Badge className="gap-1 bg-green-600"><CheckCircle2 className="size-3" /> Completed</Badge>
                  : <Badge variant={g.daysRemaining < 0 ? 'destructive' : 'secondary'}>{daysText(g)}</Badge>}
              </CardHeader>
              <CardContent className="space-y-3">
                <Progress value={g.percent} className={`h-2.5 ${g.completed ? '[&>*]:bg-green-500' : ''}`} />
                <div className="flex justify-between text-sm">
                  <span>{formatMoney(g.savedAmount)} saved of {formatMoney(g.targetAmount)}</span>
                  <span className="font-medium">{g.percent}%</span>
                </div>
                <div className="flex gap-2">
                  {!g.completed && (
                    <>
                      <Button size="sm" onClick={() => setContrib(g)}><HandCoins className="size-4" /> Add money</Button>
                      <Button size="sm" variant="outline" onClick={() => complete.mutate(g.id)}>Mark completed</Button>
                    </>
                  )}
                  <Button size="icon" variant="ghost" className="ml-auto" onClick={() => remove.mutate(g.id)} aria-label="Delete"><Trash2 className="size-4 text-destructive" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New savings goal</DialogTitle></DialogHeader>
          <form onSubmit={submitCreate} className="space-y-4">
            <Field label="Name"><Input value={form.name} maxLength={100} placeholder="e.g. Emergency fund" onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Target amount"><Input type="number" step="0.01" min="0" value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: e.target.value })} /></Field>
              <Field label="Deadline"><Input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></Field>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!contrib} onOpenChange={(o) => !o && setContrib(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add money to “{contrib?.name}”</DialogTitle></DialogHeader>
          <form onSubmit={submitContrib} className="space-y-4">
            <Field label={`Amount (${contrib ? formatMoney(contrib.remainingAmount) : ''} to go)`}>
              <Input type="number" step="0.01" min="0" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setContrib(null)}>Cancel</Button>
              <Button type="submit" disabled={contribute.isPending}>Add</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Loading, ErrorBox, Empty, PageHeader, Field } from '@/components/StateViews';
import { api } from '@/lib/api';
import { useCategories } from '@/lib/hooks';

function CategoryDialog({ open, onOpenChange, category, defaultType }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', color: '#6366f1', type: 'expense' });
  const [errors, setErrors] = useState({});

  const [lastKey, setLastKey] = useState(null);
  const key = open ? `${category?.id ?? 'new'}-${defaultType}` : null;
  if (key !== lastKey) {
    setLastKey(key);
    if (open) {
      setForm(category ? { name: category.name, color: category.color, type: category.type } : { name: '', color: '#6366f1', type: defaultType });
      setErrors({});
    }
  }

  const save = useMutation({
    mutationFn: () => category ? api.put(`/categories/${category.id}`, { name: form.name, color: form.color }) : api.post('/categories', form),
    onSuccess: () => { qc.invalidateQueries(); toast.success(category ? 'Category updated' : 'Category created'); onOpenChange(false); },
    onError: (e) => toast.error(e.message),
  });

  const submit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setErrors({ name: 'Name is required' });
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{category ? 'Edit category' : 'New category'}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Name" error={errors.name}>
            <Input value={form.name} maxLength={50} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          </Field>
          <Field label="Color">
            <Input type="color" className="h-10 w-20 p-1" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
          </Field>
          {!category && (
            <Field label="Type">
              <div className="grid grid-cols-2 gap-2">
                {['expense', 'income'].map((t) => (
                  <Button key={t} type="button" variant={form.type === t ? 'default' : 'outline'} onClick={() => setForm({ ...form, type: t })}>
                    {t === 'expense' ? 'Expense' : 'Income'}
                  </Button>
                ))}
              </div>
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Column({ title, type, cats, onNew, onEdit, onDelete }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>{title}</CardTitle>
        <Button size="sm" onClick={() => onNew(type)}><Plus className="size-4" /> New</Button>
      </CardHeader>
      <CardContent>
        {cats.length === 0 ? <Empty>No categories.</Empty> : (
          <ul className="divide-y">
            {cats.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-3">
                  <span className="size-4 rounded-full" style={{ background: c.color }} />
                  <span className="text-sm font-medium">{c.name}</span>
                  {c.isDefault && <Badge variant="secondary">default</Badge>}
                  <span className="text-xs text-muted-foreground">{c._count.transactions} txn</span>
                </div>
                <div>
                  <Button size="icon" variant="ghost" onClick={() => onEdit(c)} aria-label="Edit"><Pencil className="size-4" /></Button>
                  {!c.isDefault && <Button size="icon" variant="ghost" onClick={() => onDelete(c)} aria-label="Delete"><Trash2 className="size-4 text-destructive" /></Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function Categories() {
  const qc = useQueryClient();
  const { data: cats, isLoading, error } = useCategories();
  const [dialog, setDialog] = useState({ open: false, category: null, type: 'expense' });
  const [deleting, setDeleting] = useState(null);

  const remove = useMutation({
    mutationFn: (c) => api.del(`/categories/${c.id}?force=true`),
    onSuccess: () => { qc.invalidateQueries(); toast.success('Category deleted'); setDeleting(null); },
    onError: (e) => toast.error(e.message),
  });

  if (error) return <ErrorBox error={error} />;
  if (isLoading) return <Loading />;

  return (
    <>
      <PageHeader title="Categories" description="Organize your income and expenses" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Column title="Expense" type="expense" cats={cats.filter((c) => c.type === 'expense')}
          onNew={(type) => setDialog({ open: true, category: null, type })}
          onEdit={(category) => setDialog({ open: true, category, type: category.type })} onDelete={setDeleting} />
        <Column title="Income" type="income" cats={cats.filter((c) => c.type === 'income')}
          onNew={(type) => setDialog({ open: true, category: null, type })}
          onEdit={(category) => setDialog({ open: true, category, type: category.type })} onDelete={setDeleting} />
      </div>

      <CategoryDialog open={dialog.open} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} category={dialog.category} defaultType={dialog.type} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?._count.transactions > 0
                ? `Warning: ${deleting._count.transactions} transaction(s) use this category. They will be moved to "Other". Its budgets and recurring rules will be removed.`
                : 'This category has no transactions. This cannot be undone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate(deleting)}>Delete anyway</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

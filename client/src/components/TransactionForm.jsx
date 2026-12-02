import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Field } from '@/components/StateViews';
import { api } from '@/lib/api';
import { useCategories } from '@/lib/hooks';
import { dateInput, todayStr } from '@/lib/format';

const schema = z.object({
  type: z.enum(['income', 'expense']),
  amount: z.coerce.number({ invalid_type_error: 'Enter a valid amount' }).positive('Amount must be greater than 0'),
  categoryId: z.string().min(1, 'Select a category'),
  date: z.string().min(1, 'Pick a date'),
  notes: z.string().max(500, 'Max 500 characters').optional(),
});

const blank = { type: 'expense', amount: '', categoryId: '', date: todayStr(), notes: '' };

export default function TransactionForm({ open, onOpenChange, transaction }) {
  const qc = useQueryClient();
  const { data: cats = [] } = useCategories();
  const { register, handleSubmit, control, watch, reset, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: blank,
  });
  const type = watch('type');

  useEffect(() => {
    if (!open) return;
    reset(transaction
      ? { type: transaction.type, amount: transaction.amount, categoryId: String(transaction.categoryId), date: dateInput(transaction.date), notes: transaction.notes ?? '' }
      : { ...blank, date: todayStr() });
  }, [open, transaction, reset]);

  const save = useMutation({
    mutationFn: (v) => {
      const body = { ...v, categoryId: Number(v.categoryId), notes: v.notes || null };
      return transaction ? api.put(`/transactions/${transaction.id}`, body) : api.post('/transactions', body);
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success(transaction ? 'Transaction updated' : 'Transaction added');
      onOpenChange(false);
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{transaction ? 'Edit transaction' : 'Add transaction'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {['expense', 'income'].map((t) => (
              <Button
                key={t} type="button" variant={type === t ? 'default' : 'outline'}
                onClick={() => { setValue('type', t); setValue('categoryId', ''); }}
              >
                {t === 'expense' ? 'Expense' : 'Income'}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Amount" error={errors.amount?.message}>
              <Input type="number" step="0.01" min="0" placeholder="0.00" {...register('amount')} />
            </Field>
            <Field label="Date" error={errors.date?.message}>
              <Input type="date" {...register('date')} />
            </Field>
          </div>
          <Field label="Category" error={errors.categoryId?.message}>
            <Controller
              name="categoryId" control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {cats.filter((c) => c.type === type).map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field label="Notes" error={errors.notes?.message}>
            <Textarea rows={2} placeholder="Optional description" {...register('notes')} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Search, Repeat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import TransactionForm from '@/components/TransactionForm';
import { Loading, ErrorBox, Empty, PageHeader } from '@/components/StateViews';
import { api, qs } from '@/lib/api';
import { useCategories } from '@/lib/hooks';
import { formatMoney, formatDate } from '@/lib/format';

export default function Transactions() {
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ type: 'all', categoryId: 'all', from: '', to: '', search: '' });
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  // Debounce the search box
  useEffect(() => {
    const t = setTimeout(() => { setFilters((f) => ({ ...f, search: searchText })); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [searchText]);

  const setFilter = (k, v) => { setFilters((f) => ({ ...f, [k]: v })); setPage(1); };
  const { data: cats = [] } = useCategories();
  const { data, isLoading, error } = useQuery({
    queryKey: ['transactions', filters, page],
    queryFn: () => api.get('/transactions' + qs({ ...filters, page, limit: 10 })),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: (id) => api.del(`/transactions/${id}`),
    onSuccess: () => { qc.invalidateQueries(); toast.success('Transaction deleted'); setDeleting(null); },
    onError: (e) => toast.error(e.message),
  });

  const openForm = (t = null) => { setEditing(t); setFormOpen(true); };
  const hasFilters = Object.entries(filters).some(([, v]) => v && v !== 'all');

  return (
    <>
      <PageHeader title="Transactions" description="Track every income and expense">
        <Button onClick={() => openForm()}><Plus className="size-4" /> Add transaction</Button>
      </PageHeader>

      <Card className="mb-4 p-4">
        <div className="grid gap-3 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search notes…" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
          </div>
          <Select value={filters.type} onValueChange={(v) => setFilter('type', v)}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="expense">Expense</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.categoryId} onValueChange={(v) => setFilter('categoryId', v)}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {cats.filter((c) => filters.type === 'all' || c.type === filters.type).map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>{c.name} ({c.type})</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" disabled={!hasFilters} onClick={() => { setFilters({ type: 'all', categoryId: 'all', from: '', to: '', search: '' }); setSearchText(''); setPage(1); }}>
            Clear filters
          </Button>
          <div className="flex items-center gap-2 md:col-span-2">
            <span className="text-sm text-muted-foreground">From</span>
            <Input type="date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} />
          </div>
          <div className="flex items-center gap-2 md:col-span-2">
            <span className="text-sm text-muted-foreground">To</span>
            <Input type="date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} />
          </div>
        </div>
      </Card>

      {error ? <ErrorBox error={error} /> : isLoading ? <Loading rows={6} /> : data.data.length === 0 ? (
        <Empty>{hasFilters ? 'No transactions match your filters.' : 'No transactions yet. Add your first one!'}</Empty>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead><TableHead>Category</TableHead><TableHead>Notes</TableHead>
                <TableHead className="text-right">Amount</TableHead><TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(t.date)}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: t.category.color }} />
                      {t.category.name}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-xs truncate text-muted-foreground">
                    {t.isRecurring && <Repeat className="mr-1 inline size-3" />}{t.notes || '—'}
                  </TableCell>
                  <TableCell className={`text-right font-medium ${t.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                    {t.type === 'income' ? '+' : '-'}{formatMoney(t.amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => openForm(t)} aria-label="Edit"><Pencil className="size-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => setDeleting(t)} aria-label="Delete"><Trash2 className="size-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between border-t p-3 text-sm">
            <span className="text-muted-foreground">{data.total} transaction{data.total === 1 ? '' : 's'} · page {data.page} of {data.totalPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button size="sm" variant="outline" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        </Card>
      )}

      <TransactionForm open={formOpen} onOpenChange={setFormOpen} transaction={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this transaction?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting && `${formatMoney(deleting.amount)} · ${deleting.category.name} · ${formatDate(deleting.date)}. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate(deleting.id)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

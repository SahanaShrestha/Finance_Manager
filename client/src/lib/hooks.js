import { useQuery } from '@tanstack/react-query';
import { api, qs } from '@/lib/api';

export const useCategories = (type) =>
  useQuery({ queryKey: ['categories', type ?? 'all'], queryFn: () => api.get('/categories' + qs({ type })) });

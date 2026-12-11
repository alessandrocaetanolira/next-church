import { apiClient } from '@/lib/api';
import type { SalesReportRow } from '../services/export';

export const salesApi = {
  listForExport: () => apiClient.get<SalesReportRow[]>('/api/canteen/sales/export', { cache: 'no-store' }),
  create: <T = unknown>(input: unknown) => apiClient.post<T>('/api/canteen/sales', input),
  update: <T = unknown>(id: string, input: unknown) => apiClient.patch<T>(`/api/canteen/sales/${id}`, input),
};

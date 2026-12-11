import { apiClient } from '@/lib/api';

export type Material = {
  id: string;
  name: string;
  category: string;
  quantity: number;
  minQuantity: number;
  unit: string;
};

export type MaterialMutation = Omit<Material, 'id'>;

export const materialsApi = {
  list: () => apiClient.get<Material[]>('/api/materials'),
  create: (input: MaterialMutation) => apiClient.post<Material>('/api/materials', input),
  update: (id: string, input: MaterialMutation) => apiClient.put<Material>(`/api/materials/${id}`, input),
  updateQuantity: (id: string, quantity: number) => apiClient.patch<Material>(`/api/materials/${id}`, { quantity }),
  moveStock: (id: string, delta: number) => apiClient.patch<Material>(`/api/materials/${id}`, { delta }),
  listCategories: () => apiClient.get<string[]>('/api/materials/categories', { cache: 'no-store' }),
  createCategory: (name: string) => apiClient.post<{ name: string }>('/api/materials/categories', { name }),
  renameCategory: (currentName: string, name: string) => apiClient.patch('/api/materials/categories', { action: 'rename', currentName, name }),
  deleteCategory: (currentName: string) => apiClient.patch('/api/materials/categories', { action: 'delete', currentName }),
  remove: (id: string) => apiClient.delete<{ success: boolean }>(`/api/materials/${id}`),
};

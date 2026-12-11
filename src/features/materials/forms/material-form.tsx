'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { materialsApi, type Material } from '../api/materials.api';
import { materialFormSchema, type MaterialFormValues } from './material-form.schema';
import { MaterialFormUI } from './material-form-ui';
import { playConfirmationSound } from '@/lib/notification-sound';

const units = ['unidades', 'litros', 'kg', 'metros', 'caixas', 'pacotes', 'rolos', 'jogos'];

export function MaterialForm({ material, onSuccess, categories }: { material?: Material; onSuccess: () => void; categories: string[] }) {
  const existing = material && categories.find((name) => name.toLowerCase() === material.category.toLowerCase());
  const options = material && !existing ? [...categories, material.category] : categories;
  const category = existing || material?.category || options.find((name) => name === 'Outros') || options[0] || '';
  const form = useForm<MaterialFormValues>({
    resolver: zodResolver(materialFormSchema),
    defaultValues: { name: material?.name ?? '', category, quantity: material?.quantity ?? 0, minQuantity: material?.minQuantity ?? 0, unit: material?.unit ?? 'unidades' },
  });
  const onSubmit = async (values: MaterialFormValues) => {
    try {
      if (material) await materialsApi.update(material.id, values); else await materialsApi.create(values);
      toast.success(material ? 'Material atualizado.' : 'Material criado.');
      playConfirmationSound();
      onSuccess();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Erro ao salvar material.'); }
  };
  return <MaterialFormUI form={form} editing={Boolean(material)} categories={options} units={units} onSubmit={onSubmit} />;
}

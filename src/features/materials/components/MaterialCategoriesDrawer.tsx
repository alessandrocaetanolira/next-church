'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { materialsApi } from '../api/materials.api';
import { playConfirmationSound } from '@/lib/notification-sound';

export function MaterialCategoriesDrawer({ categories, onChanged }: { categories: string[]; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = () => { setName(''); setEditing(null); setError(''); };
  const mutate = async (apply: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await apply();
      playConfirmationSound();
      reset();
      await onChanged();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível alterar a categoria.');
    } finally { setBusy(false); }
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void mutate(() => editing ? materialsApi.renameCategory(editing, name.trim()) : materialsApi.createCategory(name.trim()));
  };

  return (
    <Drawer onOpenChange={(open) => { if (!open && !busy) reset(); }}>
      <DrawerTrigger asChild><Button variant="outline">Gerenciar categorias</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Categorias de materiais</DrawerTitle>
          <DrawerDescription>Organize as categorias usadas no estoque da igreja.</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-4 overflow-y-auto px-4 pb-6">
          <form className="space-y-2" onSubmit={save}>
            <Label htmlFor="category-name">{editing ? 'Novo nome da categoria' : 'Nova categoria'}</Label>
            <div className="flex flex-wrap gap-2">
              <Input className="min-w-40 flex-1" id="category-name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} disabled={busy} />
              <Button type="submit" disabled={busy || !name.trim()}>{editing ? 'Salvar nome' : 'Adicionar'}</Button>
              {editing && <Button type="button" variant="ghost" disabled={busy} onClick={reset}>Cancelar</Button>}
            </div>
          </form>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <ul className="divide-y">
            {categories.map((category) => (
              <li key={category} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>{category}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" disabled={busy} aria-label={`Renomear ${category}`} onClick={() => { setEditing(category); setName(category); setError(''); }}>Renomear</Button>
                  <Button size="sm" variant="ghost" disabled={busy} aria-label={`Excluir categoria ${category}`} onClick={() => {
                    if (window.confirm(`Excluir a categoria "${category}"?`)) void mutate(() => materialsApi.deleteCategory(category));
                  }}>Excluir</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

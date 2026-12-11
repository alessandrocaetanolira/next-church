'use client';

import { useEffect, useMemo, useState } from 'react';
import { useUIStore } from '@/features/ui/store';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDeleteDialog, Notice, PageHeader, SearchField } from '@/components/common';
import { WebPageLayout } from '@/components/shared/web';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { hasActionPermission } from '@/lib/access-control';
import { canManageMaterialCategories } from '@/lib/materials/access';
import { materialsApi, type Material } from '@/features/materials/api/materials.api';
import { MaterialFormCreate, MaterialFormEdit } from '@/features/materials/forms';
import { MaterialsWebTable } from '@/features/materials/components/MaterialsWebTable';
import { MaterialCategoriesDrawer } from '@/features/materials/components/MaterialCategoriesDrawer';
import { playConfirmationSound } from '@/lib/notification-sound';
import { MobileCreateFab } from '@/components/shared/MobileCreateFab';

type MaterialItem = Material;

export default function MaterialsPage() {
  const setPageTitle = useUIStore((state) => state.setPageTitle);
  const { user } = useAuth();
  const canManage = hasActionPermission(user, 'materials', 'manage');
  const canCreate = canManage || hasActionPermission(user, 'materials', 'create');
  const canUpdate = canManage || hasActionPermission(user, 'materials', 'update');
  const canDelete = canManage || hasActionPermission(user, 'materials', 'delete');
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [editingMaterial, setEditingMaterial] = useState<MaterialItem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [usedMaterial, setUsedMaterial] = useState<MaterialItem | null>(null);
  const [usedQuantity, setUsedQuantity] = useState('1');
  const [registeringUse, setRegisteringUse] = useState(false);

  const fetchMaterials = async () => {
    try {
      const data = await materialsApi.list();
      setMaterials(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Erro ao carregar materiais.');
    }
  };

  const fetchCategories = async () => {
    try { setCategories(await materialsApi.listCategories()); }
    catch { toast.error('Erro ao carregar categorias de materiais.'); }
  };

  useEffect(() => {
    setPageTitle('Materiais');
    void fetchMaterials();
    void fetchCategories();
  }, [setPageTitle]);

  const filteredMaterials = useMemo(
    () => materials.filter((material) => material.name.toLowerCase().includes(search.toLowerCase()) || material.category.toLowerCase().includes(search.toLowerCase())),
    [materials, search]
  );

  const updateQuantity = async (material: MaterialItem, delta: number) => {
    try {
      await materialsApi.moveStock(material.id, delta);
      await fetchMaterials();
      toast.success('Quantidade atualizada.');
    } catch {
      toast.error('Erro ao atualizar material.');
    }
  };

  const registerUse = async () => {
    if (!canUpdate || !usedMaterial || registeringUse) return;
    const quantity = Number(usedQuantity);
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > usedMaterial.quantity) return;
    setRegisteringUse(true);
    try {
      await materialsApi.moveStock(usedMaterial.id, -quantity);
      setUsedMaterial(null);
      await fetchMaterials();
      toast.success('Uso registrado. Estoque atualizado.');
      playConfirmationSound();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível registrar o uso.');
      await fetchMaterials();
      setUsedMaterial(null);
    } finally { setRegisteringUse(false); }
  };

  const openDialog = (material?: MaterialItem) => {
    setEditingMaterial(material ?? null);
    setDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await materialsApi.remove(deleteId);
      setDeleteId(null);
      await fetchMaterials();
      toast.success('Material removido.');
    } catch {
      toast.error('Erro ao excluir material.');
    }
  };

  return (
    <WebPageLayout>
      <PageHeader
        title="Materiais"
        description="Controle itens, quantidades mínimas e reposições por categoria."
        actions={
          <SearchField
            placeholder="Buscar materiais..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            containerClassName="w-full sm:w-80"
          />
        }
      />

      <div className="flex flex-wrap justify-end gap-2">
        {canManageMaterialCategories(user) && <MaterialCategoriesDrawer categories={categories} onChanged={async () => {
          await Promise.all([fetchCategories(), fetchMaterials()]);
        }} />}
        {canCreate && <Button className="hidden min-[1025px]:inline-flex" onClick={() => openDialog()}>
          <Plus className="w-4 h-4 mr-2" />
          Novo Material
        </Button>}
      </div>

      {materials.some((material) => material.quantity <= material.minQuantity) ? (
        <Notice
          variant="destructive"
          icon={<AlertTriangle className="h-5 w-5" />}
          title="Estoque baixo"
          description={`${materials.filter((material) => material.quantity <= material.minQuantity).length} item(s) precisam de reposição.`}
        />
      ) : null}

      <MaterialsWebTable
        materials={filteredMaterials}
        canUpdate={canUpdate}
        canDelete={canDelete}
        onUpdateQuantity={(material, delta) => void updateQuantity(material, delta)}
        onUse={(material) => { setUsedQuantity('1'); setUsedMaterial(material); }}
        onEdit={openDialog}
        onDelete={setDeleteId}
      />

      <Drawer open={dialogOpen} onOpenChange={setDialogOpen}>
        <DrawerContent className="max-h-[90vh]">
          <DrawerHeader>
            <DrawerTitle>{editingMaterial ? 'Editar Material' : 'Novo Material'}</DrawerTitle>
            <DrawerDescription>Informe a categoria, a unidade e os dados de estoque.</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pb-6">
            {!categories.length && !editingMaterial && <p className="mb-3 text-sm text-muted-foreground">Cadastre uma categoria antes de criar o material.</p>}
            {editingMaterial
              ? <MaterialFormEdit material={editingMaterial} categories={categories} onSuccess={() => { setDialogOpen(false); setEditingMaterial(null); void fetchMaterials(); }} />
              : <MaterialFormCreate categories={categories} onSuccess={() => { setDialogOpen(false); void fetchMaterials(); }} />}
          </div>
        </DrawerContent>
      </Drawer>

      {canCreate ? <MobileCreateFab label="Novo material" onClick={() => openDialog()} /> : null}

      <Drawer open={Boolean(usedMaterial)} onOpenChange={(open) => { if (!open && !registeringUse) setUsedMaterial(null); }}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Usar material</DrawerTitle>
            <DrawerDescription>{usedMaterial?.name} · {usedMaterial?.quantity} {usedMaterial?.unit} em estoque</DrawerDescription>
          </DrawerHeader>
          <form className="space-y-3 px-4 pb-6" onSubmit={(event) => { event.preventDefault(); void registerUse(); }}>
            <Label htmlFor="material-used-quantity">Quantidade usada</Label>
            <Input id="material-used-quantity" type="number" required min={1} max={usedMaterial?.quantity} step={1} value={usedQuantity} onChange={(event) => setUsedQuantity(event.target.value)} disabled={registeringUse} />
            <Button type="submit" disabled={registeringUse}>{registeringUse ? 'Registrando…' : 'Confirmar baixa'}</Button>
          </form>
        </DrawerContent>
      </Drawer>

      <ConfirmDeleteDialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
        onConfirm={() => void handleDelete()}
        title="Excluir material"
        description="O material será removido da listagem. Esta ação não pode ser desfeita."
      />
    </WebPageLayout>
  );
}

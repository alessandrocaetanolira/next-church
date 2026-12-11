import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MaterialsPage from '@/app/materials/page';

const runtime = vi.hoisted(() => ({ list: vi.fn(), categories: vi.fn(), moveStock: vi.fn(), createCategory: vi.fn() }));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ user: { role: 'ADMIN', tenantId: 'igreja-a' } }) }));
vi.mock('@/features/materials/api/materials.api', () => ({
  materialsApi: { list: runtime.list, listCategories: runtime.categories, moveStock: runtime.moveStock, createCategory: runtime.createCategory },
}));
const paper = { id: 'paper', name: 'Papel', category: 'Escritório', quantity: 8, minQuantity: 2, unit: 'pacotes' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  runtime.list.mockResolvedValue([paper]);
  runtime.categories.mockResolvedValue(['Escritório']);
  runtime.moveStock.mockResolvedValue({ ...paper, quantity: 5 });
  runtime.createCategory.mockResolvedValue({ name: 'Eventos' });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('operações na tela de Materiais', () => {
  it('registra a quantidade usada e consulta o saldo atualizado', async () => {
    render(<MaterialsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Usar material' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText(/8 pacotes em estoque/)).toBeTruthy();
    fireEvent.change(within(drawer).getByLabelText('Quantidade usada'), { target: { value: '3' } });
    runtime.list.mockResolvedValue([{ ...paper, quantity: 5 }]);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Confirmar baixa' }));
    await waitFor(() => expect(runtime.moveStock).toHaveBeenCalledWith('paper', -3));
    expect(await screen.findByText('5 pacotes')).toBeTruthy();
  });

  it('adiciona uma categoria pela tela de gerenciamento', async () => {
    render(<MaterialsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Gerenciar categorias' }));
    const drawer = await screen.findByRole('dialog');
    fireEvent.change(within(drawer).getByLabelText('Nova categoria'), { target: { value: 'Eventos' } });
    runtime.categories.mockResolvedValue(['Escritório', 'Eventos']);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Adicionar' }));
    await waitFor(() => expect(runtime.createCategory).toHaveBeenCalledWith('Eventos'));
    expect(await within(drawer).findByText('Eventos')).toBeTruthy();
  });
});

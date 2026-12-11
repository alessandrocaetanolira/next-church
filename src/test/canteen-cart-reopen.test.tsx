import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRefreshCartPrices } from '@/features/canteen/hooks/use-refresh-cart-prices';
import { useCartStore } from '@/features/canteen/store/useCartStore';

const runtime = vi.hoisted(() => ({ sync: vi.fn(), info: vi.fn() }));
vi.mock('@/features/canteen/lib/sync-products', () => ({ syncCanteenProductsFromServer: runtime.sync }));
vi.mock('@/hooks/use-connectivity', () => ({ useConnectivity: () => true }));
vi.mock('sonner', () => ({ toast: { info: runtime.info } }));

beforeEach(() => {
  vi.clearAllMocks();
  useCartStore.setState({ items: [], carts: {}, activeOwnerKey: null, isReady: false, total: 0 });
});

afterEach(cleanup);

it('atualiza o preço do carrinho salvo quando o novo turno abre, mantendo a quantidade', async () => {
  const cart = useCartStore.getState();
  cart.selectOwner({ tenantId: 'igreja-a', userId: 'membro-a', mode: 'purchase' });
  cart.addItem({ productId: 'agua', name: 'Água', quantity: 2, price: 5 });
  runtime.sync.mockResolvedValue([{ id: 'agua', price: 6, active: true, availableToday: true, stock: 10 }]);

  const { rerender } = renderHook(({ openedAt }: { openedAt: string | null }) => useRefreshCartPrices('igreja-a', true, openedAt), {
    initialProps: { openedAt: null },
  });
  expect(runtime.sync).not.toHaveBeenCalled();
  expect(useCartStore.getState().total).toBe(10);
  rerender({ openedAt: '2026-12-10T20:00:00.000Z' });

  await waitFor(() => expect(useCartStore.getState().total).toBe(12));
  expect(runtime.sync).toHaveBeenCalledWith('igreja-a');
  expect(useCartStore.getState().items[0]).toMatchObject({ quantity: 2, price: 6 });
  expect(runtime.info).toHaveBeenCalledWith(expect.stringContaining('preços do carrinho foram atualizados'));
});

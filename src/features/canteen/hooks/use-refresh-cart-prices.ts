'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { useConnectivity } from '@/hooks/use-connectivity';
import { syncCanteenProductsFromServer } from '../lib/sync-products';
import { useCartStore } from '../store/useCartStore';

export function useRefreshCartPrices(tenantId: string | undefined, cartReady: boolean, openedAt: string | null) {
  const online = useConnectivity();
  const ownerKey = useCartStore((state) => state.activeOwnerKey);

  useEffect(() => {
    if (!cartReady || !tenantId || !ownerKey || !openedAt || !online || !useCartStore.getState().items.length) return;
    let active = true;
    void syncCanteenProductsFromServer(tenantId).then((products) => {
      if (!active) return;
      const cart = useCartStore.getState();
      if (cart.activeOwnerKey !== ownerKey) return;
      const prices = new Map(products.map((product) => [product.id, product.price]));
      if (cart.refreshPrices(ownerKey, prices)) {
        toast.info('Os preços do carrinho foram atualizados. Confira o novo total antes de enviar.');
      }
      const catalog = new Map(products.map((product) => [product.id, product]));
      if (cart.items.some((item) => {
        const product = catalog.get(item.productId);
        return !product || !product.active || !product.availableToday || product.stock < item.quantity;
      })) toast.info('Alguns produtos do carrinho estão indisponíveis. Revise os itens e as quantidades.');
    }).catch(() => {
      // O servidor ainda valida preços e estoque ao receber o pedido.
    });
    return () => { active = false; };
  }, [cartReady, online, openedAt, ownerKey, tenantId]);
}

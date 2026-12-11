import { CanteenProductsPolicy } from './products.policy';
import { CanteenProductsService } from './products.service';
import { UnauthenticatedError, ValidationError } from '@/lib/http/errors';
import { getTenantClient } from '@/lib/prisma-factory';
import { CanteenProductsRepository } from './products.repository';

type ProductsUser = NonNullable<Parameters<typeof CanteenProductsPolicy.assertCatalog>[0]> & { tenantSlug?: string; id?: string; name?: string | null; authValid?: boolean };
type ControllerContext = { user: ProductsUser; service: CanteenProductsService };

/** Composição do domínio após autorização; a rota não conhece Prisma nem repositories. */
export function getProductsContext(user: ProductsUser | null | undefined, action: 'catalog' | 'manage' | 'price-report'): ControllerContext {
  if (!user?.tenantId || user.authValid === false) throw new UnauthenticatedError();
  if (action === 'catalog') CanteenProductsPolicy.assertCatalog(user);
  else if (action === 'price-report') CanteenProductsPolicy.assertPriceReport(user);
  else CanteenProductsPolicy.assertManage(user);
  return { user, service: new CanteenProductsService(new CanteenProductsRepository(getTenantClient(user.tenantId)), user.tenantSlug ?? user.tenantId) };
}

export function listProducts({ user, service }: ControllerContext) { CanteenProductsPolicy.assertCatalog(user); return service.list(); }
export function createProduct({ user, service }: ControllerContext, input: unknown) { CanteenProductsPolicy.assertManage(user); return service.create(input); }
export function updateProduct({ user, service }: ControllerContext, id: string, input: unknown) {
  CanteenProductsPolicy.assertManage(user);
  return service.update(id, input, { id: user.id, name: user.name || user.email || 'Sistema' });
}
export function listProductPriceChanges({ user, service }: ControllerContext) {
  CanteenProductsPolicy.assertPriceReport(user);
  return service.listPriceChanges();
}
export function deleteProduct({ user, service }: ControllerContext, id: string) { CanteenProductsPolicy.assertManage(user); return service.remove(id); }

export function syncProduct({ user, service }: ControllerContext, action: 'create' | 'update' | 'delete', input: unknown) {
  CanteenProductsPolicy.assertManage(user);
  const data = (input && typeof input === 'object' ? input : {}) as { id?: unknown };
  if (typeof data.id !== 'string' || !data.id.trim()) throw new ValidationError('Identificador do produto é obrigatório.');
  if (action === 'create') return service.create(input);
  if (action === 'update') return updateProduct({ user, service }, data.id, input);
  return service.remove(data.id);
}

import { hasActionPermission } from '@/lib/access-control';

export function canManageMaterialCategories(user: Parameters<typeof hasActionPermission>[0]) {
  const role = user?.role?.toUpperCase();
  return Boolean(user?.tenantId && !user.isPlatformAdmin && (role === 'ADMIN' || role === 'PASTOR')
    && hasActionPermission(user, 'materials', 'manage'));
}

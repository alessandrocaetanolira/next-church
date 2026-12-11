import { auth } from '@/auth';
import { publishTenantSignal } from '@/infra/sse/sse-broker';
import { ForbiddenError, UnauthenticatedError, ValidationError } from '@/lib/http/errors';
import { jsonError, jsonOk } from '@/lib/http/response';
import { getTenantClient } from '@/lib/prisma-factory';
import { serverLogger } from '@/lib/server/logger';
import { notifyCanteenOpened } from '@/lib/server/notification-service';
import { CanteenShiftService } from '@/server/canteen/shift.service';

async function getContext() {
  const user = (await auth())?.user;
  if (!user?.id || !user.tenantId || user.authValid === false) throw new UnauthenticatedError();
  if (user.isPlatformAdmin || user.role?.toUpperCase() !== 'ADMIN') {
    throw new ForbiddenError('Somente administradores da igreja podem gerenciar a escala.');
  }
  const prisma = getTenantClient(user.tenantId);
  const actor = { id: user.id, name: user.name || user.email || 'Administração', email: user.email };
  return { prisma, service: new CanteenShiftService(prisma), tenantId: user.tenantId, actor };
}

export async function GET(request?: Request) {
  try {
    const { service } = await getContext();
    const offset = request ? new URL(request.url).searchParams.get('historyOffset') : null;
    if (offset !== null && (!/^\d+$/.test(offset) || !Number.isSafeInteger(Number(offset)))) throw new ValidationError('Página de histórico inválida.');
    const response = jsonOk(offset === null ? await service.get() : await service.history(Number(offset)));
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) { return jsonError(error); }
}

export async function PATCH(request: Request) {
  try {
    const { prisma, service, tenantId, actor } = await getContext();
    const action = await service.change(await request.json(), actor);
    if (action !== 'edit') publishTenantSignal(tenantId, 'canteen.status.updated');
    if (action === 'open') {
      try { await notifyCanteenOpened(prisma, tenantId, actor); }
      catch { serverLogger.warn('canteen', 'Aviso de abertura não entregue; turno já confirmado.'); }
    }
    return jsonOk({ action });
  } catch (error) { return jsonError(error); }
}

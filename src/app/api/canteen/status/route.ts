import { auth } from '@/auth';
import { jsonError, jsonOk } from '@/lib/http/response';
import { getCanteenStatus, getOperationContext } from '@/server/canteen/operation.controller';

export async function GET() {
  try {
    const context = getOperationContext((await auth())?.user, 'view');
    return jsonOk(await getCanteenStatus(context.user, context.service));
  } catch (error) { return jsonError(error); }
}

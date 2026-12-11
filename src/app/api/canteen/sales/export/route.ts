import { auth } from '@/auth';
import { jsonError, jsonOk } from '@/lib/http/response';
import { getSalesContext, listSalesForExport } from '@/server/canteen/sales.controller';

export async function GET() {
  try {
    const session = await auth();
    const response = jsonOk(await listSalesForExport(getSalesContext(session?.user, 'export')));
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) { return jsonError(error); }
}

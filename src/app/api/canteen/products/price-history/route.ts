import { auth } from '@/auth';
import { jsonError, jsonOk } from '@/lib/http/response';
import { getProductsContext, listProductPriceChanges } from '@/server/canteen/products.controller';

export async function GET() {
  try {
    const context = getProductsContext((await auth())?.user, 'price-report');
    const response = jsonOk(await listProductPriceChanges(context));
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) { return jsonError(error); }
}

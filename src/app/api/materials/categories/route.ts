import { auth } from '@/auth';
import { UnauthenticatedError } from '@/lib/http/errors';
import { jsonError, jsonOk } from '@/lib/http/response';
import { getTenantClient } from '@/lib/prisma-factory';
import { MaterialCategoriesService } from '@/server/materials/material-categories.service';
import { MaterialsPolicy } from '@/server/materials/materials.policy';

async function getService(manage: boolean) {
  const user = (await auth())?.user;
  if (!user?.tenantId || user.authValid === false) throw new UnauthenticatedError();
  if (manage) MaterialsPolicy.assertManageCategories(user);
  else MaterialsPolicy.assertView(user);
  return new MaterialCategoriesService(getTenantClient(user.tenantId));
}

export async function GET() {
  try {
    const response = jsonOk(await (await getService(false)).list());
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) { return jsonError(error); }
}

export async function POST(request: Request) {
  try { return jsonOk(await (await getService(true)).create(await request.json()), 201); }
  catch (error) { return jsonError(error); }
}

export async function PATCH(request: Request) {
  try { return jsonOk(await (await getService(true)).change(await request.json())); }
  catch (error) { return jsonError(error); }
}

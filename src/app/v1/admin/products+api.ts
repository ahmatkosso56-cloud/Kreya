import { requireAdmin } from '@/server/admin-auth';
import { listAdminProducts, parseAdminListQuery } from '@/server/admin-service';
import { errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    return json(request, { products: await listAdminProducts(parseAdminListQuery(request)) });
  } catch (error) {
    return errorResponse(request, error);
  }
}

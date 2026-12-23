import { errorResponse, json, options, requireUser } from '@/server/http';
import { listCreatorProducts } from '@/server/product-service';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user.role !== 'creator') return json(request, { code: 'CREATOR_REQUIRED', message: 'Un compte créateur est requis.' }, 403);
    return json(request, { products: await listCreatorProducts(user.id) });
  } catch (error) { return errorResponse(request, error); }
}

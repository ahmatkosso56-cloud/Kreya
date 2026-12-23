import { listFavoriteProductIds, toggleFavorite } from '@/server/favorite-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { return json(request, { productIds: await listFavoriteProductIds((await requireUser(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as { productId?: string };
    if (!body.productId) throw new ApiError(400, 'PRODUCT_REQUIRED', 'Produit requis.');
    return json(request, { favorited: await toggleFavorite(user.id, body.productId) });
  } catch (error) { return errorResponse(request, error); }
}

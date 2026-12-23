import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';
import { claimFreeProduct } from '@/server/library-service';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const body = await request.json() as { productId?: string };
    if (!body.productId) throw new ApiError(400, 'PRODUCT_REQUIRED', 'Produit requis.');
    return json(request, await claimFreeProduct((await requireUser(request)).id, body.productId));
  } catch (error) { return errorResponse(request, error); }
}

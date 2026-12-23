import { createProductDownload } from '@/server/product-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const id = new URL(request.url).searchParams.get('id');
    if (!id) throw new ApiError(400, 'PRODUCT_REQUIRED', 'Produit requis.');
    return json(request, { download: await createProductDownload(user.id, id) });
  } catch (error) {
    return errorResponse(request, error);
  }
}

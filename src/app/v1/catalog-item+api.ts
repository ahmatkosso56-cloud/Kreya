import { getCatalogItem } from '@/server/catalog-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const type = params.get('type'); const id = params.get('id');
    if (!type || !id) throw new ApiError(400, 'CATALOG_ITEM_REQUIRED', 'Contenu requis.');
    return json(request, { item: await getCatalogItem(type, id) });
  } catch (error) { return errorResponse(request, error); }
}

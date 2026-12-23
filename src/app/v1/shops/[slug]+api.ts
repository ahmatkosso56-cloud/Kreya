import { getPublicShop } from '@/server/creator-shop-service';
import { errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request, { slug }: { slug: string }) {
  try { return json(request, { shop: await getPublicShop(slug) }); }
  catch (error) { return errorResponse(request, error); }
}

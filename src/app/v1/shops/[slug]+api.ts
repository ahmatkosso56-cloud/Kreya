import { getPublicShop } from '@/server/creator-shop-service';
import { errorResponse, json, optionalUser, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request, { slug }: { slug: string }) {
  try {
    const user = await optionalUser(request);
    return json(request, { shop: await getPublicShop(slug, user?.id ?? null) });
  }
  catch (error) { return errorResponse(request, error); }
}

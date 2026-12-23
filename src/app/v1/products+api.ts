import { errorResponse, json, options, requireUser } from '@/server/http';
import { createProduct, listPublishedProducts } from '@/server/product-service';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { return json(request, { products: await listPublishedProducts() }); }
  catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, { product: await createProduct(user.id, user.role, await request.json()) }, 201);
  } catch (error) { return errorResponse(request, error); }
}

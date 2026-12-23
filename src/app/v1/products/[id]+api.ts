import { archiveProduct, updateProduct } from '@/server/product-service';
import { errorResponse, noContent, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function PUT(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { product: await updateProduct(user.id, user.role, id, await request.json()) });
  } catch (error) { return errorResponse(request, error); }
}
export async function DELETE(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    await archiveProduct(user.id, user.role, id);
    return noContent(request);
  } catch (error) { return errorResponse(request, error); }
}

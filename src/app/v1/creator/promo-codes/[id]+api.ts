import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';
import { setPromoCodeActive } from '@/server/promo-service';

export function OPTIONS(request: Request) { return options(request); }

export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user.role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
    const body = await request.json() as { active?: unknown };
    return json(request, { promoCode: await setPromoCodeActive(user.id, id, body.active) });
  } catch (error) { return errorResponse(request, error); }
}

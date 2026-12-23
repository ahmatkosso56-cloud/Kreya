import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';
import { createPromoCode, listCreatorPromoCodes } from '@/server/promo-service';

export function OPTIONS(request: Request) { return options(request); }

async function requireCreator(request: Request) {
  const user = await requireUser(request);
  if (user.role !== 'creator') throw new ApiError(403, 'CREATOR_REQUIRED', 'Un compte créateur est requis.');
  return user;
}

export async function GET(request: Request) {
  try { return json(request, { promoCodes: await listCreatorPromoCodes((await requireCreator(request)).id) }); }
  catch (error) { return errorResponse(request, error); }
}

export async function POST(request: Request) {
  try {
    const user = await requireCreator(request);
    return json(request, { promoCode: await createPromoCode(user.id, await request.json()) }, 201);
  } catch (error) { return errorResponse(request, error); }
}

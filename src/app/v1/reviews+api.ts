import { deleteReview, listReviews, saveReview } from '@/server/review-service';
import { errorResponse, noContent, json, options, requireUser } from '@/server/http';

const GUEST_ID = '00000000-0000-0000-0000-000000000000';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try {
    // Les avis sont publics : un visiteur venu d’une boutique partagée peut les lire.
    const userId = request.headers.has('authorization') ? (await requireUser(request)).id : GUEST_ID;
    const params = new URL(request.url).searchParams;
    return json(request, await listReviews(userId, params.get('type'), params.get('itemId')));
  } catch (error) { return errorResponse(request, error); }
}
export async function PUT(request: Request) {
  try { await saveReview((await requireUser(request)).id, await request.json()); return json(request, { success: true }); }
  catch (error) { return errorResponse(request, error); }
}
export async function DELETE(request: Request) {
  try {
    const user = await requireUser(request); const params = new URL(request.url).searchParams;
    await deleteReview(user.id, params.get('type'), params.get('itemId')); return noContent(request);
  } catch (error) { return errorResponse(request, error); }
}

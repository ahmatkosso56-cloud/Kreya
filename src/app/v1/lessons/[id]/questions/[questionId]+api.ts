import { deleteLessonQuestion, setQuestionResolved } from '@/server/lesson-qa-service';
import { ApiError, errorResponse, json, noContent, options, requireUser } from '@/server/http';

type Params = { id: string; questionId: string };

export function OPTIONS(request: Request) { return options(request); }

/** `{ resolved }` : marque la question comme résolue, ou la rouvre. */
export async function PATCH(request: Request, { id, questionId }: Params) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null) as { resolved?: unknown } | null;
    if (typeof body?.resolved !== 'boolean') throw new ApiError(400, 'INVALID_RESOLVED', 'Indique si la question est résolue.');
    return json(request, await setQuestionResolved(user.id, id, questionId, body.resolved));
  } catch (error) { return errorResponse(request, error); }
}

export async function DELETE(request: Request, { id, questionId }: Params) {
  try { await deleteLessonQuestion((await requireUser(request)).id, id, questionId); return noContent(request); }
  catch (error) { return errorResponse(request, error); }
}

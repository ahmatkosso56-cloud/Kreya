import { removeCoursePart, setLessonPreview } from '@/server/course-service';
import { ApiError, errorResponse, json, noContent, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function DELETE(request: Request, { id, moduleId, lessonId }: { id: string; moduleId: string; lessonId: string }) {
  try {
    const user = await requireUser(request);
    await removeCoursePart(user.id, user.role, id, { moduleId, lessonId });
    return noContent(request);
  } catch (error) { return errorResponse(request, error); }
}

/** `{ isPreview }` : rend la leçon visible sans achat, ou la referme. */
export async function PATCH(request: Request, { id, moduleId, lessonId }: { id: string; moduleId: string; lessonId: string }) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null) as { isPreview?: unknown } | null;
    if (typeof body?.isPreview !== 'boolean') throw new ApiError(400, 'INVALID_PREVIEW', 'Indique si la leçon est en aperçu.');
    await setLessonPreview(user.id, user.role, id, moduleId, lessonId, body.isPreview);
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}

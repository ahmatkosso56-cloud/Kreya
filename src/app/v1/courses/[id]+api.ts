import { archiveCourse, updateCourseDetails, updateCourseStatus } from '@/server/course-service';
import { ApiError, errorResponse, noContent, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function PUT(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as { status?: 'draft' | 'published'; title?: string };
    if (body.title !== undefined) return json(request, { course: await updateCourseDetails(user.id, user.role, id, body) });
    if (body.status !== 'draft' && body.status !== 'published') throw new ApiError(400, 'INVALID_STATUS', 'Statut invalide.');
    await updateCourseStatus(user.id, user.role, id, body.status);
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}
export async function DELETE(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    await archiveCourse(user.id, user.role, id);
    return noContent(request);
  } catch (error) { return errorResponse(request, error); }
}

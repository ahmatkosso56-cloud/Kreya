import { removeCoursePart } from '@/server/course-service';
import { errorResponse, noContent, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function DELETE(request: Request, { id, moduleId, lessonId }: { id: string; moduleId: string; lessonId: string }) {
  try {
    const user = await requireUser(request);
    await removeCoursePart(user.id, user.role, id, { moduleId, lessonId });
    return noContent(request);
  } catch (error) { return errorResponse(request, error); }
}

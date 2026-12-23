import { enrollFreeCourse } from '@/server/catalog-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as { courseId?: string };
    if (!body.courseId) throw new ApiError(400, 'COURSE_REQUIRED', 'Formation requise.');
    await enrollFreeCourse(user.id, body.courseId);
    return json(request, { success: true });
  } catch (error) { return errorResponse(request, error); }
}

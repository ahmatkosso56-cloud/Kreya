import { getAccessibleLesson } from '@/server/course-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const id = new URL(request.url).searchParams.get('id');
    if (!id) throw new ApiError(400, 'LESSON_REQUIRED', 'Leçon requise.');
    return json(request, await getAccessibleLesson(user.id, id));
  } catch (error) {
    return errorResponse(request, error);
  }
}

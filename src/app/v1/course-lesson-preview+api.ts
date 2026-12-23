import { getPreviewLesson } from '@/server/course-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Public : une leçon que le créateur a mise en aperçu gratuit. */
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get('id');
    if (!id) throw new ApiError(400, 'LESSON_REQUIRED', 'Leçon requise.');
    return json(request, await getPreviewLesson(id));
  } catch (error) { return errorResponse(request, error); }
}

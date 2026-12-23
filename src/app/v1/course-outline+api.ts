import { getCourseOutline } from '@/server/course-service';
import { ApiError, errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Public : programme d’une formation publiée, sans les vidéos. */
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get('id');
    if (!id) throw new ApiError(400, 'COURSE_REQUIRED', 'Formation requise.');
    return json(request, { outline: await getCourseOutline(id) });
  } catch (error) { return errorResponse(request, error); }
}

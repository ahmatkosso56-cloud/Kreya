import { addCourseLesson } from '@/server/course-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request, { id, moduleId }: { id: string; moduleId: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { lesson: await addCourseLesson(user.id, user.role, id, moduleId, await request.json()) }, 201);
  } catch (error) { return errorResponse(request, error); }
}

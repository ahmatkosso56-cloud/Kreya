import { createCourse, listCourses } from '@/server/course-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const requested = new URL(request.url).searchParams.get('scope');
    const scope = requested === 'teaching' || requested === 'learning' ? requested : user.role === 'creator' ? 'teaching' : 'learning';
    return json(request, { courses: await listCourses(user.id, scope) });
  } catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, { course: await createCourse(user.id, user.role, await request.json()) }, 201);
  } catch (error) { return errorResponse(request, error); }
}

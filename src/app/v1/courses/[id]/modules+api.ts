import { addCourseModule } from '@/server/course-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { module: await addCourseModule(user.id, user.role, id, await request.json()) }, 201);
  } catch (error) { return errorResponse(request, error); }
}

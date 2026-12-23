import { errorResponse, json, options, requireUser } from '@/server/http';
import { getLessonQuiz, saveLessonQuiz } from '@/server/lesson-quiz-service';

type Params = { id: string };

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request, { id }: Params) {
  try {
    const user = await requireUser(request);
    return json(request, await getLessonQuiz(user.id, id));
  } catch (error) { return errorResponse(request, error); }
}
export async function PUT(request: Request, { id }: Params) {
  try {
    const user = await requireUser(request);
    return json(request, await saveLessonQuiz(user.id, id, await request.json().catch(() => null)));
  } catch (error) { return errorResponse(request, error); }
}

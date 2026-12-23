import { errorResponse, json, options, requireUser } from '@/server/http';
import { submitQuizAttempt } from '@/server/lesson-quiz-service';

export function OPTIONS(request: Request) { return options(request); }
export async function POST(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, await submitQuizAttempt(user.id, id, await request.json().catch(() => null)), 201);
  } catch (error) { return errorResponse(request, error); }
}

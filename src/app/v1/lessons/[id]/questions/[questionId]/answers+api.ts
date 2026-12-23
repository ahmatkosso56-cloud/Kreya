import { answerLessonQuestion } from '@/server/lesson-qa-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function POST(request: Request, { id, questionId }: { id: string; questionId: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { answer: await answerLessonQuestion(user.id, id, questionId, await request.json().catch(() => null)) }, 201);
  } catch (error) { return errorResponse(request, error); }
}

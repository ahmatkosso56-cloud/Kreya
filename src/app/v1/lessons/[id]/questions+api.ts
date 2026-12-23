import { askLessonQuestion, listLessonQuestions } from '@/server/lesson-qa-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Questions-réponses d’une leçon, pour les inscrits et le créateur. */
export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, await listLessonQuestions(user.id, id));
  } catch (error) { return errorResponse(request, error); }
}

export async function POST(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { question: await askLessonQuestion(user.id, id, await request.json().catch(() => null)) }, 201);
  } catch (error) { return errorResponse(request, error); }
}

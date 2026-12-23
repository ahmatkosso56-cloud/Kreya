import { deleteLessonAnswer } from '@/server/lesson-qa-service';
import { errorResponse, noContent, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function DELETE(request: Request, { id, questionId, answerId }: { id: string; questionId: string; answerId: string }) {
  try { await deleteLessonAnswer((await requireUser(request)).id, id, questionId, answerId); return noContent(request); }
  catch (error) { return errorResponse(request, error); }
}

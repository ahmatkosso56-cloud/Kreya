import { errorResponse, json, options, requireUser } from '@/server/http';
import { deleteLessonNote, updateLessonNote } from '@/server/lesson-note-service';

export function OPTIONS(request: Request) { return options(request); }

export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { note: await updateLessonNote(user.id, id, await request.json().catch(() => null)) });
  } catch (error) { return errorResponse(request, error); }
}

export async function DELETE(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    await deleteLessonNote(user.id, id);
    return json(request, { deleted: true });
  } catch (error) { return errorResponse(request, error); }
}

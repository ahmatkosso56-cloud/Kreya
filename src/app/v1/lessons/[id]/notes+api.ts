import { errorResponse, json, options, requireUser } from '@/server/http';
import { addLessonNote, listLessonNotes } from '@/server/lesson-note-service';

export function OPTIONS(request: Request) { return options(request); }

/** Mes notes personnelles sur une leçon : personne d’autre ne les voit. */
export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { notes: await listLessonNotes(user.id, id) });
  } catch (error) { return errorResponse(request, error); }
}

export async function POST(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, { note: await addLessonNote(user.id, id, await request.json().catch(() => null)) }, 201);
  } catch (error) { return errorResponse(request, error); }
}

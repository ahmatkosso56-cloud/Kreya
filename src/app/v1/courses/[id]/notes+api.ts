import { errorResponse, json, options, requireUser } from '@/server/http';
import { listCourseNotes } from '@/server/lesson-note-service';

export function OPTIONS(request: Request) { return options(request); }

/** Toutes mes notes d’une formation, dans l’ordre du programme. */
export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    return json(request, await listCourseNotes(user.id, id));
  } catch (error) { return errorResponse(request, error); }
}

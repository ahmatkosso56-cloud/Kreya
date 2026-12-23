import { listCreatorQuestions } from '@/server/lesson-qa-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Questions des apprenants qui attendent une réponse du créateur. */
export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, { questions: await listCreatorQuestions(user.id, user.role) });
  } catch (error) { return errorResponse(request, error); }
}

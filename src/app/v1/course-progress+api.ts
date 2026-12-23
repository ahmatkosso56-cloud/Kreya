import { getCompletedLessonIds, getRecentLearningActivity, setLessonCompleted } from '@/server/course-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const [completedLessonIds, activity] = await Promise.all([getCompletedLessonIds(user.id), getRecentLearningActivity(user.id)]);
    return json(request, { completedLessonIds, activity });
  } catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as { lessonId?: string; completed?: boolean };
    if (!body.lessonId || typeof body.completed !== 'boolean') throw new ApiError(400, 'INVALID_PROGRESS', 'Progression invalide.');
    const { certificate } = await setLessonCompleted(user.id, body.lessonId, body.completed);
    return json(request, { success: true, certificate });
  } catch (error) { return errorResponse(request, error); }
}

import { ApiError, errorResponse, json } from '@/server/http';
import { sendLiveReminders } from '@/server/live-service';
import { secretsMatch } from '@/server/webhook-security';

/** Tâche planifiée (toutes les 15 minutes) : à appeler avec l’en-tête « Authorization: Bearer CRON_SECRET ». */
async function run(request: Request) {
  try {
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!secretsMatch(process.env.CRON_SECRET, token)) throw new ApiError(401, 'UNAUTHORIZED', 'Accès refusé.');
    return json(request, await sendLiveReminders());
  } catch (error) { return errorResponse(request, error); }
}

export const GET = run;
export const POST = run;

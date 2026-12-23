import { getLeaderboard } from '@/server/community-service';
import { errorResponse, json, optionalUser, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** `?period=7d|30d|all` */
export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await optionalUser(request);
    const requested = new URL(request.url).searchParams.get('period');
    const period = requested === '30d' || requested === 'all' ? requested : '7d';
    return json(request, { leaderboard: await getLeaderboard(id, user?.id ?? null, period) });
  } catch (error) { return errorResponse(request, error); }
}

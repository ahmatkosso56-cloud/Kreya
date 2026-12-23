import { errorResponse, json, options, requireUser } from '@/server/http';
import { getConversation, replyInConversation } from '@/server/message-service';

type Params = { id: string };

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request, { id }: Params) {
  try {
    const user = await requireUser(request);
    return json(request, await getConversation(user.id, id, new URL(request.url).searchParams.get('before')));
  } catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request, { id }: Params) {
  try {
    const user = await requireUser(request);
    return json(request, { message: await replyInConversation(user.id, id, await request.json().catch(() => null)) }, 201);
  } catch (error) { return errorResponse(request, error); }
}

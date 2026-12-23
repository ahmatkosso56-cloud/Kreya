import { errorResponse, json, options, requireUser } from '@/server/http';
import { findConversationWith, listConversations, sendFirstMessage } from '@/server/message-service';

export function OPTIONS(request: Request) { return options(request); }
/** Boîte de réception, ou `?with=<userId>` pour retrouver la conversation avec quelqu’un. */
export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const withUser = new URL(request.url).searchParams.get('with');
    if (withUser) return json(request, { conversationId: await findConversationWith(user.id, withUser) });
    return json(request, await listConversations(user.id));
  } catch (error) { return errorResponse(request, error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, await sendFirstMessage(user.id, await request.json().catch(() => null)), 201);
  } catch (error) { return errorResponse(request, error); }
}

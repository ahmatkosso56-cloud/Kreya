import { deleteChannel } from '@/server/community-channels-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function DELETE(request: Request, { id, channelId }: { id: string; channelId: string }) {
  try { await deleteChannel(id, channelId, (await requireUser(request)).id); return json(request, { success: true }); }
  catch (error) { return errorResponse(request, error); }
}

import { generateAiContent, parseAiRequest } from '@/server/ai-service';
import { errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, await generateAiContent(user, parseAiRequest(await request.json())));
  } catch (error) {
    return errorResponse(request, error);
  }
}

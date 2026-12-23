import { searchCatalog } from '@/server/catalog-service';
import { errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }
export async function GET(request: Request) {
  try { return json(request, await searchCatalog(new URL(request.url).searchParams)); }
  catch (error) { return errorResponse(request, error); }
}

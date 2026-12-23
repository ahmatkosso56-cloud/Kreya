import { getPublicCertificate } from '@/server/course-service';
import { errorResponse, json, options } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

/** Public : vérification d’un certificat à partir de son numéro. */
export async function GET(request: Request, { id }: { id: string }) {
  try {
    return json(request, { certificate: await getPublicCertificate(id) });
  } catch (error) { return errorResponse(request, error); }
}

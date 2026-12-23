import { claimCertificate, listMyCertificates } from '@/server/course-service';
import { ApiError, errorResponse, json, options, requireUser } from '@/server/http';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, { certificates: await listMyCertificates(user.id) });
  } catch (error) { return errorResponse(request, error); }
}

/** `{ courseId }` : délivre le certificat d’une formation déjà terminée. */
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json().catch(() => null) as { courseId?: unknown } | null;
    if (typeof body?.courseId !== 'string') throw new ApiError(400, 'COURSE_REQUIRED', 'Formation requise.');
    return json(request, { certificate: await claimCertificate(user.id, body.courseId) });
  } catch (error) { return errorResponse(request, error); }
}

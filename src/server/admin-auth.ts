import { database } from '@/server/database';
import { ApiError, requireUser } from '@/server/http';

export function configuredAdminEmails() {
  return (process.env.ADMIN_EMAILS ?? process.env.KREYA_ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export async function requireAdmin(request: Request) {
  const identity = await requireUser(request);
  const rows = await database()`
    SELECT email, role
    FROM users
    WHERE id = ${identity.id}
      AND status = 'active'
    LIMIT 1
  ` as { email: string; role: string }[];
  const user = rows[0];
  if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Session administrateur invalide.');

  const email = user.email.toLowerCase();
  const isAdminRole = user.role === 'admin';
  const isBootstrapAdmin = configuredAdminEmails().includes(email);
  if (!isAdminRole && !isBootstrapAdmin) {
    throw new ApiError(403, 'ADMIN_REQUIRED', 'Accès administrateur requis.');
  }
  if (!isAdminRole && isBootstrapAdmin && process.env.NODE_ENV === 'production') {
    throw new ApiError(403, 'ADMIN_ROLE_REQUIRED', 'Le compte doit avoir le rôle ADMIN en production.');
  }

  return { ...identity, email, role: user.role };
}

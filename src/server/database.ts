import { neon } from '@neondatabase/serverless';

import { ApiError } from '@/server/api-error';

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new ApiError(503, 'DATABASE_NOT_CONFIGURED', 'Base PostgreSQL non configurée.');
  return neon(url);
}

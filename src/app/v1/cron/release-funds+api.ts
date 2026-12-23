import { ApiError, errorResponse, json } from '@/server/http';
import { releaseEligibleCreatorFunds } from '@/server/settlement-service';
import { secretsMatch } from '@/server/webhook-security';

/** Tâche planifiée (quotidienne) : à appeler avec l’en-tête « Authorization: Bearer CRON_SECRET ». */
async function run(request: Request) {
  try {
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!secretsMatch(process.env.CRON_SECRET, token)) throw new ApiError(401, 'UNAUTHORIZED', 'Accès refusé.');
    const total = { releasedAmount: 0, debtRepaid: 0, availableAdded: 0, batches: 0 };
    for (let batch = 0; batch < 20; batch += 1) {
      const result = await releaseEligibleCreatorFunds({ limit: 500 });
      if (!result.releasedWallets) break;
      total.releasedAmount += result.releasedAmount;
      total.debtRepaid += result.debtRepaid;
      total.availableAdded += result.availableAdded;
      total.batches += 1;
    }
    return json(request, total);
  } catch (error) {
    return errorResponse(request, error);
  }
}

export const GET = run;
export const POST = run;

import { errorResponse, json, options, requireUser } from '@/server/http';
import { paymentStore, publicPayment } from '@/server/payment-store';

export function OPTIONS(request: Request) { return options(request); }

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    return json(request, { payments: (await paymentStore.listForBuyer(user.id)).map(publicPayment) });
  } catch (error) {
    return errorResponse(request, error);
  }
}

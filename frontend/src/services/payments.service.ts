import type { PayWayPrepareResult, PayWayVerifyResult } from '../types/api';
import { API_V1, apiRequest } from './api';

export interface PayWayPreparePayload {
  orderId?: string;
  items?: Array<{ ticketTypeId: string; quantity: number }>;
  currency?: string;
  firstname?: string;
  lastname?: string;
  email?: string;
  phone?: string;
  guestName?: string;
  guestEmail?: string;
  guestPhone?: string;
  idempotencyKey?: string;
}

export interface PayWayVerifyPayload {
  orderId: string;
  tranId?: string;
}

function guestHeaders(guestToken?: string | null): Record<string, string> {
  return guestToken ? { 'x-guest-token': guestToken } : {};
}

export const paymentsService = {
  preparePayWayCheckout(
    payload: PayWayPreparePayload,
    guestToken?: string | null,
  ): Promise<PayWayPrepareResult> {
    return apiRequest<PayWayPrepareResult>(`${API_V1}/payments/payway/prepare`, {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: guestHeaders(guestToken),
      skipUnauthorizedCallback: Boolean(guestToken),
    });
  },

  verifyPayWayPayment(
    payload: PayWayVerifyPayload,
    guestToken?: string | null,
  ): Promise<PayWayVerifyResult> {
    return apiRequest<PayWayVerifyResult>(`${API_V1}/payments/payway/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: guestHeaders(guestToken),
      skipUnauthorizedCallback: Boolean(guestToken),
    });
  },
};

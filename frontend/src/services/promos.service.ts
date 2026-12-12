import type {
  DiscountType,
  PromoCodeRecord,
  PromoValidationResult,
} from '../types/api';
import { API_V1, apiRequest } from './api';

export const promosService = {
  validate(payload: {
    code: string;
    items: Array<{ ticketTypeId: string; quantity: number }>;
  }): Promise<PromoValidationResult> {
    return apiRequest<PromoValidationResult>(`${API_V1}/promos/validate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  list(): Promise<PromoCodeRecord[]> {
    return apiRequest<PromoCodeRecord[]>(`${API_V1}/promos`);
  },

  create(payload: {
    code: string;
    discountType: DiscountType;
    discountValue: number;
    eventId: string;
    maxUses?: number;
    expiresAt?: string;
  }): Promise<PromoCodeRecord> {
    return apiRequest<PromoCodeRecord>(`${API_V1}/promos`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(
    id: string,
    payload: { isActive?: boolean; maxUses?: number; expiresAt?: string },
  ): Promise<PromoCodeRecord> {
    return apiRequest<PromoCodeRecord>(
      `${API_V1}/promos/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },
};

import { Injectable } from '@nestjs/common';

export interface PayWayCheckTransactionPayload {
  req_time: string;
  merchant_id: string;
  tran_id: string;
  hash: string;
}

export interface PayWayCheckTransactionResponse {
  data?: {
    tran_id?: string;
    merchant_ref?: string;
    payment_status?: string;
    payment_status_code?: number | string;
    apv?: string;
    total_amount?: number | string;
    original_amount?: number | string;
    currency?: string;
    transaction_date?: string;
    payer_account?: string;
    bank_name?: string;
    [key: string]: unknown;
  };
  status?: {
    code?: string | number;
    message?: string;
    tran_id?: string;
  };
  [key: string]: unknown;
}

@Injectable()
export class PayWayHttpClient {
  async checkTransaction(
    url: string,
    payload: PayWayCheckTransactionPayload,
  ): Promise<PayWayCheckTransactionResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const rawText = await response.text();
      let parsed: PayWayCheckTransactionResponse = {};
      if (rawText) {
        try {
          parsed = JSON.parse(rawText) as PayWayCheckTransactionResponse;
        } catch {
          throw new Error(`Invalid JSON response from PayWay (${response.status})`);
        }
      }

      if (!response.ok && !parsed.status) {
        throw new Error(`PayWay HTTP ${response.status}`);
      }

      return parsed;
    } finally {
      clearTimeout(timer);
    }
  }
}

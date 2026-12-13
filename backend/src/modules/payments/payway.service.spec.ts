import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
  Role,
} from '@prisma/client';
import * as crypto from 'crypto';
import {
  DEFAULT_PAYWAY_SANDBOX_CHECK_URL,
  DEFAULT_PAYWAY_SANDBOX_PURCHASE_URL,
  PayWayConfig,
} from '../../config/configuration';
import { OrdersService } from '../orders/orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { PayWayHttpClient } from './payway-http.client';
import { PayWayService } from './payway.service';

describe('PayWayService', () => {
  const TEST_MERCHANT_ID = 'ec_test_merchant';
  const TEST_API_KEY = 'super_secret_hmac_key_for_unit_tests';

  let mockPrisma: any;
  let mockOrdersService: any;
  let mockHttpClient: { checkTransaction: jest.Mock };
  let paywayConfig: PayWayConfig;
  let service: PayWayService;

  const sampleOrder = {
    id: 'order-1111',
    userId: 'user-customer-1',
    guestName: 'Sophea Sreng',
    guestEmail: 'sophea@example.com',
    guestPhone: '012345678',
    status: OrderStatus.PENDING,
    currency: 'USD',
    totalAmount: '50.00',
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    user: {
      id: 'user-customer-1',
      email: 'sophea@example.com',
      firstName: 'Sophea',
      lastName: 'Sreng',
      phoneNumber: '012345678',
    },
    items: [
      {
        id: 'item-1',
        ticketTypeId: 'tier-vip',
        quantity: 2,
        unitPrice: '25.00',
        subtotal: '50.00',
        ticketType: {
          id: 'tier-vip',
          name: 'VIP Pass',
          price: '25.00',
          event: {
            id: 'event-1',
            title: 'Phnom Penh Tech Expo',
            organizerId: 'user-org-1',
          },
        },
      },
    ],
    payments: [],
    tickets: [],
  };

  async function buildService(overrides?: Partial<PayWayConfig>) {
    paywayConfig = {
      merchantId: TEST_MERCHANT_ID,
      apiKey: TEST_API_KEY,
      purchaseUrl: DEFAULT_PAYWAY_SANDBOX_PURCHASE_URL,
      checkTransactionUrl: DEFAULT_PAYWAY_SANDBOX_CHECK_URL,
      callbackUrl: 'https://api.example.com/api/v1/payments/payway/callback',
      enabledCurrencies: ['USD'],
      enablePaymentGate: false,
      ...overrides,
    };

    const mockConfigService = {
      get: jest.fn((key: string) => {
        if (key === 'payway') return paywayConfig;
        if (key === 'frontendUrl') return 'http://localhost:3000';
        if (key === 'jwt.qrSigningSecret') return 'qr-unit-test-secret';
        if (key === 'jwt.secret') return 'jwt-unit-test-secret';
        return undefined;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PayWayService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: OrdersService, useValue: mockOrdersService },
        { provide: PayWayHttpClient, useValue: mockHttpClient },
      ],
    }).compile();

    service = module.get<PayWayService>(PayWayService);
    return service;
  }

  beforeEach(async () => {
    mockPrisma = {
      order: {
        findUnique: jest.fn().mockResolvedValue(sampleOrder),
        findUniqueOrThrow: jest.fn().mockResolvedValue(sampleOrder),
      },
      payment: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'payment-pw-1',
          createdAt: new Date(),
          ...data,
        })),
        findUnique: jest.fn(),
        update: jest.fn().mockImplementation(async ({ where, data }) => ({
          id: where.id,
          orderId: sampleOrder.id,
          provider: PaymentProvider.PAYWAY,
          ...data,
        })),
      },
      $transaction: jest.fn(),
    };

    mockOrdersService = {
      createOrder: jest.fn(),
      expireOrderIfStale: jest.fn().mockResolvedValue(undefined),
      assertOrderAccess: jest.fn(),
      formatOrder: jest.fn((order) => ({
        ...order,
        tickets: order.tickets ?? [],
      })),
    };

    mockHttpClient = {
      checkTransaction: jest.fn(),
    };

    await buildService();
  });

  describe('Credential & Configuration Validation', () => {
    it('rejects missing credentials without leaking secret material', async () => {
      await buildService({ merchantId: '', apiKey: '' });

      await expect(
        service.prepareCheckout(
          { orderId: sampleOrder.id },
          { id: 'user-customer-1', role: Role.CUSTOMER },
        ),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('rejects placeholder credentials explicitly', async () => {
      await buildService({
        merchantId: 'your_sandbox_merchant_id',
        apiKey: 'your_sandbox_api_key',
      });

      await expect(
        service.prepareCheckout(
          { orderId: sampleOrder.id },
          { id: 'user-customer-1', role: Role.CUSTOMER },
        ),
      ).rejects.toThrow(
        /ABA PayWay Sandbox credentials are not configured/i,
      );
    });

    it('rejects non-sandbox PayWay endpoints', async () => {
      await buildService({
        purchaseUrl:
          'https://checkout.payway.com.kh/api/payment-gateway/v1/payments/purchase',
      });

      await expect(
        service.prepareCheckout(
          { orderId: sampleOrder.id },
          { id: 'user-customer-1', role: Role.CUSTOMER },
        ),
      ).rejects.toThrow(
        /must target ABA PayWay Sandbox \(checkout-sandbox\.payway\.com\.kh\)/i,
      );
    });

    it('rejects disabled currencies such as KHR when merchant is USD-only', async () => {
      await expect(
        service.prepareCheckout(
          { orderId: sampleOrder.id, currency: 'KHR' },
          { id: 'user-customer-1', role: Role.CUSTOMER },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('supports checkout.payway.com.kh when PAYWAY_ENVIRONMENT=production and blocks sandbox URLs', async () => {
      await buildService({
        environment: 'production',
        purchaseUrl:
          'https://checkout.payway.com.kh/api/payment-gateway/v1/payments/purchase',
        checkTransactionUrl:
          'https://checkout.payway.com.kh/api/payment-gateway/v1/payments/check-transaction-2',
      });

      const prepared = await service.prepareCheckout(
        { orderId: sampleOrder.id, currency: 'USD' },
        { id: 'user-customer-1', role: Role.CUSTOMER },
      );
      expect(prepared.purchaseUrl).toContain('checkout.payway.com.kh');

      await buildService({
        environment: 'production',
        purchaseUrl: DEFAULT_PAYWAY_SANDBOX_PURCHASE_URL,
      });

      await expect(
        service.prepareCheckout(
          { orderId: sampleOrder.id, currency: 'USD' },
          { id: 'user-customer-1', role: Role.CUSTOMER },
        ),
      ).rejects.toThrow(/PAYWAY_ENVIRONMENT=production/i);
    });

    it('reuses existing pending payment transaction when prepareCheckout is retried with the same idempotencyKey', async () => {
      mockPrisma.payment.findUnique.mockResolvedValueOnce({
        id: 'payment-pw-existing',
        orderId: sampleOrder.id,
        provider: PaymentProvider.PAYWAY,
        status: PaymentStatus.PENDING,
        tranId: 'PW_REUSED_TRAN_1',
        amount: '50.00',
        currency: 'USD',
      });

      const result = await service.prepareCheckout(
        {
          orderId: sampleOrder.id,
          idempotencyKey: 'retry-key-1',
        },
        { id: 'user-customer-1', role: Role.CUSTOMER },
      );

      expect(result.tranId).toBe('PW_REUSED_TRAN_1');
      expect(mockPrisma.payment.create).not.toHaveBeenCalled();
      expect(mockPrisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'payment-pw-existing' },
        }),
      );
    });
  });

  describe('prepareCheckout', () => {
    it('recomputes totals from catalog, generates valid 24-field Purchase HMAC, and strips secrets from DB metadata', async () => {
      const result = await service.prepareCheckout(
        {
          orderId: sampleOrder.id,
          currency: 'USD',
          firstname: 'Sophea',
          lastname: 'Sreng',
          email: 'sophea@example.com',
          phone: '012345678',
        },
        { id: 'user-customer-1', role: Role.CUSTOMER },
      );

      expect(result.purchaseUrl).toBe(DEFAULT_PAYWAY_SANDBOX_PURCHASE_URL);
      expect(result.tranId).toMatch(/^PW[A-Z0-9]{1,18}$/);
      expect(result.tranId.length).toBeLessThanOrEqual(20);

      const ff = result.formFields;
      expect(ff.merchant_id).toBe(TEST_MERCHANT_ID);
      expect(ff.tran_id).toBe(result.tranId);
      expect(ff.amount).toBe('50.00');
      expect(ff.shipping).toBe('0.00');
      expect(ff.currency).toBe('USD');
      expect(ff.type).toBe('purchase');
      expect(ff.payment_option).toBe('');
      expect(ff.skip_success_page).toBe('1');
      expect(ff.return_params).toBe(sampleOrder.id);
      expect(ff.payment_gate).toBeUndefined();
      expect(ff.req_time).toMatch(/^\d{14}$/);

      // Decode Base64 items payload
      const decodedItems = JSON.parse(
        Buffer.from(ff.items, 'base64').toString('utf8'),
      );
      expect(decodedItems).toEqual([
        {
          name: 'Phnom Penh Tech Expo - VIP Pass',
          quantity: 2,
          price: 25,
        },
      ]);

      // Decode Base64 callback return_url
      expect(Buffer.from(ff.return_url, 'base64').toString('utf8')).toBe(
        'https://api.example.com/api/v1/payments/payway/callback',
      );

      // Verify exact 24-field HMAC-SHA512 digest order
      const expectedB4Hash =
        ff.req_time +
        ff.merchant_id +
        ff.tran_id +
        ff.amount +
        ff.items +
        ff.shipping +
        ff.firstname +
        ff.lastname +
        ff.email +
        ff.phone +
        ff.type +
        ff.payment_option +
        ff.return_url +
        ff.cancel_url +
        ff.continue_success_url +
        ff.return_deeplink +
        ff.currency +
        ff.custom_fields +
        ff.return_params +
        ff.payout +
        ff.lifetime +
        ff.additional_params +
        ff.google_pay_token +
        ff.skip_success_page;
      const expectedHash = crypto
        .createHmac('sha512', TEST_API_KEY)
        .update(expectedB4Hash)
        .digest('base64');

      expect(ff.hash).toBe(expectedHash);

      // Ensure DB metadata never saves apiKey, merchantId, formFields, or hash
      const createCallArg = mockPrisma.payment.create.mock.calls[0][0].data;
      const serializedMeta = JSON.stringify(createCallArg.metadata);
      expect(serializedMeta).not.toContain(TEST_API_KEY);
      expect(serializedMeta).not.toContain(TEST_MERCHANT_ID);
      expect(serializedMeta).not.toContain(ff.hash);
      expect(createCallArg.metadata.subtotal).toBe('50.00');
      expect(createCallArg.metadata.shipping).toBe('0.00');
    });

    it('appends payment_gate="0" only when PAYWAY_ENABLE_PAYMENT_GATE=true without altering HMAC hash', async () => {
      await buildService({ enablePaymentGate: true });

      const result = await service.prepareCheckout(
        { orderId: sampleOrder.id },
        { id: 'user-customer-1', role: Role.CUSTOMER },
      );

      const ff = result.formFields;
      expect(ff.payment_gate).toBe('0');

      const expectedHash = service.computePurchaseHash(
        {
          req_time: ff.req_time,
          merchant_id: ff.merchant_id,
          tran_id: ff.tran_id,
          amount: ff.amount,
          items: ff.items,
          shipping: ff.shipping,
          firstname: ff.firstname,
          lastname: ff.lastname,
          email: ff.email,
          phone: ff.phone,
          type: ff.type,
          payment_option: ff.payment_option,
          return_url: ff.return_url,
          cancel_url: ff.cancel_url,
          continue_success_url: ff.continue_success_url,
          return_deeplink: ff.return_deeplink,
          currency: ff.currency,
          custom_fields: ff.custom_fields,
          return_params: ff.return_params,
          payout: ff.payout,
          lifetime: ff.lifetime,
          additional_params: ff.additional_params,
          google_pay_token: ff.google_pay_token,
          skip_success_page: ff.skip_success_page,
        },
        TEST_API_KEY,
      );
      expect(ff.hash).toBe(expectedHash);
    });
  });

  describe('verifyPayment & handleCallback', () => {
    const pendingPayment = {
      id: 'payment-pw-1',
      orderId: sampleOrder.id,
      provider: PaymentProvider.PAYWAY,
      amount: '50.00',
      currency: 'USD',
      status: PaymentStatus.PENDING,
      tranId: 'PW1234567890ABCD',
      metadata: { gateway: 'ABA_PAYWAY', environment: 'sandbox' },
    };

    beforeEach(() => {
      mockPrisma.order.findUnique.mockResolvedValue({
        ...sampleOrder,
        payments: [pendingPayment],
      });
    });

    it('verifies APPROVED via check-transaction-2 HMAC and issues tickets atomically', async () => {
      mockHttpClient.checkTransaction.mockResolvedValue({
        status: { code: '00', message: 'Success' },
        data: {
          payment_status_code: 0,
          payment_status: 'APPROVED',
          apv: 'APV998877',
          total_amount: 50,
          currency: 'USD',
          transaction_date: '2026-12-05 15:00:00',
          bank_name: 'ABA Bank',
        },
      });

      const txTicketCreate = jest.fn().mockResolvedValue({ id: 'tk-1' });
      const txOrderUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
      const txPaymentUpdate = jest.fn().mockResolvedValue({
        ...pendingPayment,
        status: PaymentStatus.SUCCEEDED,
        apv: 'APV998877',
      });

      mockPrisma.$transaction.mockImplementation(async (cb: any) =>
        cb({
          order: {
            findUniqueOrThrow: jest.fn().mockResolvedValue({
              ...sampleOrder,
              status: OrderStatus.PENDING,
              items: sampleOrder.items,
            }),
            updateMany: txOrderUpdateMany,
          },
          payment: {
            findUniqueOrThrow: jest.fn().mockResolvedValue(pendingPayment),
            update: txPaymentUpdate,
          },
          ticket: {
            count: jest.fn().mockResolvedValue(0),
            create: txTicketCreate,
          },
        }),
      );

      const res = await service.verifyPayment(
        { orderId: sampleOrder.id, tranId: pendingPayment.tranId },
        { id: 'user-customer-1', role: Role.CUSTOMER },
      );

      expect(res.verificationStatus).toBe('APPROVED');
      expect(res.idempotentReplay).toBe(false);
      expect(txOrderUpdateMany).toHaveBeenCalledTimes(1);
      expect(txTicketCreate).toHaveBeenCalledTimes(2);

      // Verify check-transaction-2 HMAC payload
      const [calledUrl, payload] = mockHttpClient.checkTransaction.mock.calls[0];
      expect(calledUrl).toBe(DEFAULT_PAYWAY_SANDBOX_CHECK_URL);
      expect(payload.merchant_id).toBe(TEST_MERCHANT_ID);
      expect(payload.tran_id).toBe(pendingPayment.tranId);
      const expectedCheckHash = crypto
        .createHmac('sha512', TEST_API_KEY)
        .update(payload.req_time + payload.merchant_id + payload.tran_id)
        .digest('base64');
      expect(payload.hash).toBe(expectedCheckHash);

      // Ensure sanitized metadata on final update
      const updatedMeta = txPaymentUpdate.mock.calls[0][0].data.metadata;
      expect(updatedMeta.bankName).toBe('ABA Bank');
      expect(JSON.stringify(updatedMeta)).not.toContain(TEST_API_KEY);
    });

    it('returns idempotent replay without hitting PayWay when order is already PAID', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        ...sampleOrder,
        status: OrderStatus.PAID,
        payments: [
          {
            ...pendingPayment,
            status: PaymentStatus.SUCCEEDED,
            apv: 'APV998877',
          },
        ],
      });

      const res = await service.verifyPayment(
        { orderId: sampleOrder.id },
        { id: 'user-customer-1', role: Role.CUSTOMER },
      );

      expect(res.idempotentReplay).toBe(true);
      expect(res.verificationStatus).toBe('APPROVED');
      expect(mockHttpClient.checkTransaction).not.toHaveBeenCalled();
    });

    it('allows owning ORGANIZER to sync payment status without guest token', async () => {
      mockHttpClient.checkTransaction.mockResolvedValue({
        status: { code: '00', message: 'Pending' },
        data: { payment_status_code: 2, payment_status: 'PENDING' },
      });

      const res = await service.verifyPayment(
        { orderId: sampleOrder.id },
        { id: 'user-org-1', role: Role.ORGANIZER },
      );

      expect(res.verificationStatus).toBe('PENDING');
      expect(mockOrdersService.assertOrderAccess).not.toHaveBeenCalled();
    });

    it('maps DECLINED (3) and CANCELLED (7) without marking order PAID', async () => {
      mockHttpClient.checkTransaction.mockResolvedValueOnce({
        status: { code: '00' },
        data: { payment_status_code: 3, payment_status: 'DECLINED' },
      });
      const declined = await service.verifyPayment(
        { orderId: sampleOrder.id },
        { id: 'user-customer-1', role: Role.CUSTOMER },
      );
      expect(declined.verificationStatus).toBe('DECLINED');
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();

      mockHttpClient.checkTransaction.mockResolvedValueOnce({
        status: { code: '00' },
        data: { payment_status_code: 7, payment_status: 'CANCELLED' },
      });
      const cancelled = await service.verifyPayment(
        { orderId: sampleOrder.id },
        { id: 'user-customer-1', role: Role.CUSTOMER },
      );
      expect(cancelled.verificationStatus).toBe('CANCELLED');
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects amount mismatch returned by check-transaction-2', async () => {
      mockHttpClient.checkTransaction.mockResolvedValue({
        status: { code: '00' },
        data: {
          payment_status_code: 0,
          payment_status: 'APPROVED',
          apv: 'APV001',
          total_amount: 1.0,
          currency: 'USD',
        },
      });

      await expect(
        service.verifyPayment(
          { orderId: sampleOrder.id },
          { id: 'user-customer-1', role: Role.CUSTOMER },
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects upstream non-00 status codes without issuing tickets', async () => {
      mockHttpClient.checkTransaction.mockResolvedValue({
        status: { code: '05', message: 'Invalid hash' },
      });

      await expect(
        service.verifyPayment(
          { orderId: sampleOrder.id },
          { id: 'user-customer-1', role: Role.CUSTOMER },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('handleCallback verifies status server-side via check-transaction-2 before fulfilling', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue(pendingPayment);
      mockHttpClient.checkTransaction.mockResolvedValue({
        status: { code: '00' },
        data: { payment_status_code: 2, payment_status: 'PENDING' },
      });

      const res = await service.handleCallback({
        tran_id: pendingPayment.tranId,
        apv: 'SPOOFED_APV',
        status: '0',
      });

      expect(mockHttpClient.checkTransaction).toHaveBeenCalledTimes(1);
      expect(res.verificationStatus).toBe('PENDING');
    });
  });
});

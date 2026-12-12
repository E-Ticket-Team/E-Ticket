import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
  Role,
  TicketStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { fromMinorUnits, toMinorUnits } from '../../common/utils/money.util';
import {
  generateTicketCode,
  hashCredential,
  signTicketCredential,
} from '../../common/utils/qr-credential.util';
import {
  DEFAULT_PAYWAY_SANDBOX_CHECK_URL,
  DEFAULT_PAYWAY_SANDBOX_PURCHASE_URL,
  PayWayConfig,
  PayWayEnvironment,
} from '../../config/configuration';
import { AuthenticatedActor } from '../events/events.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrdersService } from '../orders/orders.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  PayWayCallbackDto,
  PayWayPrepareDto,
  PayWayVerifyDto,
} from './dto/payway.dto';
import {
  PayWayCheckTransactionResponse,
  PayWayHttpClient,
} from './payway-http.client';

export type PayWayVerificationOutcome =
  | 'APPROVED'
  | 'PENDING'
  | 'DECLINED'
  | 'CANCELLED'
  | 'REFUNDED';

const PLACEHOLDER_CREDENTIALS = new Set([
  'your_sandbox_merchant_id',
  'your_sandbox_api_key',
  'changeme',
  'placeholder',
  'replace_me',
  'merchant_id',
  'api_key',
  'xxx',
]);

export function formatUtcReqTime(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    String(date.getUTCFullYear()) +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds())
  );
}

export function splitFullName(
  fullName?: string | null,
  fallbackFirst?: string | null,
  fallbackLast?: string | null,
): { firstname: string; lastname: string } {
  if (fallbackFirst?.trim() && fallbackLast?.trim()) {
    return {
      firstname: fallbackFirst.trim().slice(0, 50),
      lastname: fallbackLast.trim().slice(0, 50),
    };
  }
  const cleaned = (fullName || fallbackFirst || 'Ticket Buyer').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return {
      firstname: (parts[0] || 'Ticket').slice(0, 50),
      lastname: (fallbackLast?.trim() || 'Buyer').slice(0, 50),
    };
  }
  return {
    firstname: parts[0].slice(0, 50),
    lastname: parts.slice(1).join(' ').slice(0, 50),
  };
}

@Injectable()
export class PayWayService {
  private readonly logger = new Logger(PayWayService.name);
  private readonly qrSigningSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly ordersService: OrdersService,
    private readonly httpClient: PayWayHttpClient,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {
    this.qrSigningSecret =
      this.configService.get<string>('jwt.qrSigningSecret') ||
      this.configService.get<string>('jwt.secret') ||
      'eticket-qr-signing-secret-change-in-production-2026';
  }

  private getValidatedConfig(): PayWayConfig & {
    environment: PayWayEnvironment;
    frontendUrl: string;
  } {
    const payway = this.configService.get<PayWayConfig>('payway') ?? {
      environment: 'sandbox' as PayWayEnvironment,
      merchantId: '',
      apiKey: '',
      purchaseUrl: DEFAULT_PAYWAY_SANDBOX_PURCHASE_URL,
      checkTransactionUrl: DEFAULT_PAYWAY_SANDBOX_CHECK_URL,
      callbackUrl: '',
      enabledCurrencies: ['USD'],
      enablePaymentGate: false,
    };

    const environment: PayWayEnvironment =
      payway.environment === 'production' ? 'production' : 'sandbox';
    const merchantId = (payway.merchantId || '').trim();
    const apiKey = (payway.apiKey || '').trim();

    if (
      !merchantId ||
      !apiKey ||
      PLACEHOLDER_CREDENTIALS.has(merchantId.toLowerCase()) ||
      PLACEHOLDER_CREDENTIALS.has(apiKey.toLowerCase())
    ) {
      throw new ServiceUnavailableException(
        `ABA PayWay ${environment === 'production' ? 'Production' : 'Sandbox'} credentials are not configured. Set valid PAYWAY_MERCHANT_ID and PAYWAY_API_KEY in server environment variables and confirm merchant activation with ABA PayWay support.`,
      );
    }

    const purchaseUrl = payway.purchaseUrl || DEFAULT_PAYWAY_SANDBOX_PURCHASE_URL;
    const checkUrl =
      payway.checkTransactionUrl || DEFAULT_PAYWAY_SANDBOX_CHECK_URL;

    this.assertGatewayUrl(purchaseUrl, 'PAYWAY_PURCHASE_URL', environment);
    this.assertGatewayUrl(
      checkUrl,
      'PAYWAY_CHECK_TRANSACTION_URL',
      environment,
    );

    const frontendUrl = (
      this.configService.get<string>('frontendUrl') || 'http://localhost:3000'
    )
      .trim()
      .replace(/\/+$/, '');

    return {
      ...payway,
      environment,
      merchantId,
      apiKey,
      purchaseUrl,
      checkTransactionUrl: checkUrl,
      frontendUrl,
    };
  }

  private assertGatewayUrl(
    rawUrl: string,
    label: string,
    environment: PayWayEnvironment,
  ) {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new ServiceUnavailableException(`Invalid URL configured for ${label}`);
    }
    if (parsed.protocol !== 'https:') {
      throw new ServiceUnavailableException(`${label} must use HTTPS.`);
    }
    if (environment === 'production') {
      if (parsed.hostname !== 'checkout.payway.com.kh') {
        throw new ServiceUnavailableException(
          `${label} must target ABA PayWay Production (checkout.payway.com.kh) when PAYWAY_ENVIRONMENT=production.`,
        );
      }
      return;
    }
    if (!parsed.hostname.includes('checkout-sandbox.payway.com.kh')) {
      throw new ServiceUnavailableException(
        `${label} must target ABA PayWay Sandbox (checkout-sandbox.payway.com.kh) in this integration.`,
      );
    }
  }

  public computePurchaseHash(
    fields: {
      req_time: string;
      merchant_id: string;
      tran_id: string;
      amount: string;
      items: string;
      shipping: string;
      firstname: string;
      lastname: string;
      email: string;
      phone: string;
      type: string;
      payment_option: string;
      return_url: string;
      cancel_url: string;
      continue_success_url: string;
      return_deeplink: string;
      currency: string;
      custom_fields: string;
      return_params: string;
      payout: string;
      lifetime: string;
      additional_params: string;
      google_pay_token: string;
      skip_success_page: string;
    },
    apiKey: string,
  ): string {
    const b4hash =
      fields.req_time +
      fields.merchant_id +
      fields.tran_id +
      fields.amount +
      fields.items +
      fields.shipping +
      fields.firstname +
      fields.lastname +
      fields.email +
      fields.phone +
      fields.type +
      fields.payment_option +
      fields.return_url +
      fields.cancel_url +
      fields.continue_success_url +
      fields.return_deeplink +
      fields.currency +
      fields.custom_fields +
      fields.return_params +
      fields.payout +
      fields.lifetime +
      fields.additional_params +
      fields.google_pay_token +
      fields.skip_success_page;

    return crypto.createHmac('sha512', apiKey).update(b4hash).digest('base64');
  }

  public computeCheckTransactionHash(
    reqTime: string,
    merchantId: string,
    tranId: string,
    apiKey: string,
  ): string {
    const b4hash = reqTime + merchantId + tranId;
    return crypto.createHmac('sha512', apiKey).update(b4hash).digest('base64');
  }

  private generateTranId(): string {
    const timePart = Date.now().toString(36).toUpperCase();
    const randPart = crypto.randomBytes(4).toString('hex').toUpperCase();
    return `PW${timePart}${randPart}`.slice(0, 20);
  }

  async prepareCheckout(
    dto: PayWayPrepareDto,
    currentUser?: AuthenticatedActor | null,
    guestToken?: string | null,
  ) {
    const config = this.getValidatedConfig();

    let resolvedOrderId = dto.orderId;
    let newlyCreatedGuestToken: string | undefined;

    if (!resolvedOrderId) {
      if (!dto.items || dto.items.length === 0) {
        throw new BadRequestException(
          'Provide either an existing pending orderId or ticket items to prepare ABA PayWay checkout.',
        );
      }

      const fallbackFullName = [dto.firstname, dto.lastname]
        .filter(Boolean)
        .join(' ')
        .trim();

      const created = await this.ordersService.createOrder(currentUser?.id ?? null, {
        items: dto.items,
        guestName: dto.guestName || fallbackFullName || undefined,
        guestEmail: dto.guestEmail || dto.email,
        guestPhone: dto.guestPhone || dto.phone,
        promoCode: dto.promoCode,
      });

      resolvedOrderId = created.id;
      if ('guestToken' in created && typeof created.guestToken === 'string') {
        newlyCreatedGuestToken = created.guestToken;
      }
    }

    const activeGuestToken = newlyCreatedGuestToken ?? guestToken ?? null;

    await this.ordersService.expireOrderIfStale(resolvedOrderId);

    const order = await this.prisma.order.findUnique({
      where: { id: resolvedOrderId },
      include: {
        user: true,
        items: {
          include: {
            ticketType: {
              include: { event: true },
            },
          },
        },
        payments: { orderBy: { createdAt: 'desc' } },
        tickets: {
          include: { ticketType: { include: { event: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID "${resolvedOrderId}" not found`);
    }

    this.ordersService.assertOrderAccess(order, currentUser, activeGuestToken);

    if (order.status === OrderStatus.PAID) {
      throw new ConflictException('Order has already been paid');
    }
    if (
      order.status === OrderStatus.EXPIRED ||
      (order.expiresAt && order.expiresAt <= new Date())
    ) {
      throw new ConflictException('Order reservation has expired');
    }
    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException(`Order cannot be paid in status ${order.status}`);
    }

    // Recompute authoritative subtotal and total strictly from PostgreSQL catalog prices
    let subtotalCents = 0;
    const rawItems = order.items.map((item) => {
      const unitCents = toMinorUnits(item.ticketType.price);
      const itemSubtotalCents = unitCents * item.quantity;
      subtotalCents += itemSubtotalCents;
      return {
        name: `${item.ticketType.event.title} - ${item.ticketType.name}`.slice(
          0,
          100,
        ),
        quantity: item.quantity,
        price: Number(fromMinorUnits(unitCents)),
      };
    });

    const discountCents = toMinorUnits(
      (order as unknown as { discountAmount?: Prisma.Decimal | string | number })
        .discountAmount ?? 0,
    );
    const shippingCents = 0;
    const grandTotalCents = Math.max(0, subtotalCents - discountCents) + shippingCents;
    const orderTotalCents = toMinorUnits(order.totalAmount);
    const paywayItems =
      discountCents > 0
        ? [
            {
              name: `${order.items[0]?.ticketType?.event?.title || 'Tickets'} (Promo Applied)`.slice(
                0,
                100,
              ),
              quantity: 1,
              price: Number(fromMinorUnits(grandTotalCents - shippingCents)),
            },
          ]
        : rawItems;

    if (grandTotalCents <= 0) {
      throw new BadRequestException(
        'Orders with a $0.00 total do not require ABA PayWay payment processing.',
      );
    }

    if (grandTotalCents !== orderTotalCents) {
      throw new ConflictException(
        'Order amount does not match authoritative catalog pricing. Please create a fresh reservation.',
      );
    }

    const currency = (dto.currency || order.currency || 'USD').toUpperCase();
    if (!config.enabledCurrencies.includes(currency)) {
      throw new BadRequestException(
        `Currency "${currency}" is not enabled on this ABA PayWay merchant profile (${config.enabledCurrencies.join(', ')}). Confirm enabled currencies with ABA PayWay support.`,
      );
    }
    if (currency !== order.currency.toUpperCase()) {
      throw new BadRequestException(
        `Order currency (${order.currency}) cannot be switched to ${currency} at payment prepare.`,
      );
    }

    const requestedIdemKey = dto.idempotencyKey?.trim();
    let existingPreparedPayment = null;
    if (requestedIdemKey) {
      existingPreparedPayment = await this.prisma.payment.findUnique({
        where: { idempotencyKey: requestedIdemKey },
      });
      if (existingPreparedPayment && existingPreparedPayment.orderId !== order.id) {
        throw new ConflictException(
          'Idempotency key has already been used for a different order',
        );
      }
      if (
        existingPreparedPayment &&
        existingPreparedPayment.status === PaymentStatus.FAILED
      ) {
        existingPreparedPayment = null;
      }
    }

    const tranId =
      existingPreparedPayment?.tranId || this.generateTranId();
    const reqTime = formatUtcReqTime();
    const shipping = fromMinorUnits(shippingCents);
    // ABA PayWay sums amount + shipping; keep amount = grandTotal - shipping so total matches exactly.
    const netAmount = fromMinorUnits(grandTotalCents - shippingCents);
    const itemsBase64 = Buffer.from(
      JSON.stringify(paywayItems),
      'utf8',
    ).toString('base64');

    const { firstname, lastname } = splitFullName(
      order.guestName,
      dto.firstname || order.user?.firstName,
      dto.lastname || order.user?.lastName,
    );
    const email = (
      dto.email ||
      order.user?.email ||
      order.guestEmail ||
      'buyer@eticket.com.kh'
    )
      .trim()
      .toLowerCase()
      .slice(0, 50);
    const phone = (
      dto.phone ||
      order.user?.phoneNumber ||
      order.guestPhone ||
      ''
    )
      .trim()
      .slice(0, 20);

    const encodedReturnUrl = config.callbackUrl
      ? Buffer.from(config.callbackUrl, 'utf8').toString('base64')
      : '';
    const continueSuccessUrl = `${config.frontendUrl}/checkout/${order.id}?payway_return=1&tran_id=${encodeURIComponent(tranId)}`;
    const cancelUrl = `${config.frontendUrl}/checkout/${order.id}?payway_cancel=1&tran_id=${encodeURIComponent(tranId)}`;

    const remainingMs = order.expiresAt
      ? Math.max(3 * 60 * 1000, order.expiresAt.getTime() - Date.now())
      : 15 * 60 * 1000;
    const lifetimeMinutes = Math.max(
      3,
      Math.min(43200, Math.ceil(remainingMs / 60000)),
    );

    const signableFields = {
      req_time: reqTime,
      merchant_id: config.merchantId,
      tran_id: tranId,
      amount: netAmount,
      items: itemsBase64,
      shipping,
      firstname,
      lastname,
      email,
      phone,
      type: 'purchase',
      payment_option: '',
      return_url: encodedReturnUrl,
      cancel_url: cancelUrl,
      continue_success_url: continueSuccessUrl,
      return_deeplink: '',
      currency,
      custom_fields: '',
      return_params: order.id,
      payout: '',
      lifetime: String(lifetimeMinutes),
      additional_params: '',
      google_pay_token: '',
      skip_success_page: '1',
    };

    const hash = this.computePurchaseHash(signableFields, config.apiKey);

    const idempotencyKey = requestedIdemKey || `payway-${tranId}`;

    // Never persist merchantId, apiKey, or signed form_fields/hash in database metadata
    const payment = existingPreparedPayment
      ? await this.prisma.payment.update({
          where: { id: existingPreparedPayment.id },
          data: {
            reqTime,
            gatewayStatusText: 'PREPARED',
          },
        })
      : await this.prisma.payment.create({
          data: {
            orderId: order.id,
            provider: PaymentProvider.PAYWAY,
            amount: fromMinorUnits(grandTotalCents),
            currency,
            status: PaymentStatus.PENDING,
            idempotencyKey,
            tranId,
            reqTime,
            gatewayStatusText: 'PREPARED',
            metadata: {
              gateway: 'ABA_PAYWAY',
              environment: config.environment,
              subtotal: netAmount,
              shipping,
              itemsCount: paywayItems.length,
            },
          },
        });

    const formFields: Record<string, string> = {
      ...signableFields,
      hash,
      ...(config.enablePaymentGate ? { payment_gate: '0' } : {}),
    };

    const formattedOrder = this.ordersService.formatOrder(order);

    return {
      purchaseUrl: config.purchaseUrl,
      tranId,
      formFields,
      payment,
      order: {
        ...formattedOrder,
        ...(newlyCreatedGuestToken ? { guestToken: newlyCreatedGuestToken } : {}),
      },
    };
  }

  async verifyPayment(
    dto: PayWayVerifyDto,
    currentUser?: AuthenticatedActor | null,
    guestToken?: string | null,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: {
        items: { include: { ticketType: { include: { event: true } } } },
        payments: { orderBy: { createdAt: 'desc' } },
        tickets: {
          include: { ticketType: { include: { event: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID "${dto.orderId}" not found`);
    }

    const isEventOrganizer =
      currentUser?.role === Role.ORGANIZER &&
      order.items.length > 0 &&
      order.items.every((item) => item.ticketType.event.organizerId === currentUser.id);
    if (!isEventOrganizer) {
      this.ordersService.assertOrderAccess(order, currentUser, guestToken);
    }

    const targetPayment = dto.tranId
      ? order.payments.find(
          (p) =>
            p.provider === PaymentProvider.PAYWAY &&
            p.tranId === dto.tranId?.trim(),
        )
      : order.payments.find(
          (p) => p.provider === PaymentProvider.PAYWAY && Boolean(p.tranId),
        );

    if (!targetPayment || !targetPayment.tranId) {
      throw new NotFoundException(
        'No ABA PayWay transaction has been prepared for this order yet',
      );
    }

    if (
      order.status === OrderStatus.PAID &&
      targetPayment.status === PaymentStatus.SUCCEEDED
    ) {
      return {
        idempotentReplay: true,
        verificationStatus: 'APPROVED' as PayWayVerificationOutcome,
        message: 'Payment already verified and tickets issued.',
        payment: targetPayment,
        order: this.ordersService.formatOrder(order),
      };
    }

    return this.executeCheckTransaction(order.id, targetPayment.id, targetPayment.tranId);
  }

  async handleCallback(dto: PayWayCallbackDto) {
    const tranId = dto.tran_id.trim();
    const payment = await this.prisma.payment.findUnique({
      where: { tranId },
    });

    if (!payment || payment.provider !== PaymentProvider.PAYWAY) {
      throw new NotFoundException(
        `No ABA PayWay payment found for transaction "${tranId}"`,
      );
    }

    if (payment.status === PaymentStatus.SUCCEEDED) {
      const order = await this.prisma.order.findUniqueOrThrow({
        where: { id: payment.orderId },
        include: {
          items: { include: { ticketType: { include: { event: true } } } },
          payments: { orderBy: { createdAt: 'desc' } },
          tickets: {
            include: { ticketType: { include: { event: true } } },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      return {
        idempotentReplay: true,
        verificationStatus: 'APPROVED' as PayWayVerificationOutcome,
        message: 'Transaction already verified.',
        payment,
        order: this.ordersService.formatOrder(order),
      };
    }

    // Never trust unauthenticated callback payload alone; always query check-transaction-2 server-side
    return this.executeCheckTransaction(payment.orderId, payment.id, tranId);
  }

  private async executeCheckTransaction(
    orderId: string,
    paymentId: string,
    tranId: string,
  ) {
    const config = this.getValidatedConfig();
    const reqTime = formatUtcReqTime();
    const hash = this.computeCheckTransactionHash(
      reqTime,
      config.merchantId,
      tranId,
      config.apiKey,
    );

    let gatewayResp: PayWayCheckTransactionResponse;
    try {
      gatewayResp = await this.httpClient.checkTransaction(
        config.checkTransactionUrl,
        {
          req_time: reqTime,
          merchant_id: config.merchantId,
          tran_id: tranId,
          hash,
        },
      );
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Upstream connection failure';
      this.logger.warn(
        `PayWay check-transaction-2 failed for order=${orderId} tranId=${tranId}: ${errMsg}`,
      );
      throw new BadGatewayException(
        'Unable to verify payment status with ABA PayWay Sandbox right now. Please try again.',
      );
    }

    const apiCode = String(gatewayResp.status?.code ?? '');
    const apiMessage = gatewayResp.status?.message || '';

    if (apiCode && apiCode !== '00' && apiCode !== '0') {
      this.logger.warn(
        `PayWay check-transaction-2 upstream status code=${apiCode} order=${orderId} tranId=${tranId}`,
      );
      throw new BadRequestException(
        `ABA PayWay verification returned status ${apiCode}${apiMessage ? `: ${apiMessage}` : ''}. Confirm merchant profile settings and enabled currencies with ABA PayWay support.`,
      );
    }

    const txData = gatewayResp.data ?? {};
    const statusCode =
      txData.payment_status_code !== undefined
        ? String(txData.payment_status_code)
        : '';
    const statusText = String(txData.payment_status || '').toUpperCase();
    const apv = txData.apv ? String(txData.apv) : null;

    const outcome = this.interpretOutcome(statusCode, statusText);

    if (outcome === 'APPROVED') {
      const orderRecord = await this.prisma.order.findUniqueOrThrow({
        where: { id: orderId },
      });

      if (txData.currency) {
        const returnedCurrency = String(txData.currency).trim().toUpperCase();
        if (returnedCurrency !== orderRecord.currency.toUpperCase()) {
          throw new ConflictException(
            `Gateway currency mismatch (${returnedCurrency} vs ${orderRecord.currency})`,
          );
        }
      }

      if (txData.total_amount !== undefined) {
        const returnedCents = toMinorUnits(String(txData.total_amount));
        const expectedCents = toMinorUnits(orderRecord.totalAmount);
        if (returnedCents !== expectedCents) {
          throw new ConflictException(
            'Gateway settlement amount does not match authoritative order total',
          );
        }
      }

      return this.finalizeApprovedTransaction(
        orderId,
        paymentId,
        tranId,
        statusCode || '0',
        statusText || 'APPROVED',
        apv,
        txData,
      );
    }

    if (outcome === 'DECLINED' || outcome === 'CANCELLED') {
      const reason =
        outcome === 'CANCELLED'
          ? 'Payment was cancelled in ABA PayWay checkout.'
          : 'Payment was declined by ABA PayWay / card issuer.';

      const updatedPayment = await this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: PaymentStatus.FAILED,
          apv,
          gatewayStatusCode: statusCode || null,
          gatewayStatusText: outcome,
          failureReason: reason,
        },
      });

      const hydratedOrder = await this.loadHydratedOrder(orderId);
      return {
        idempotentReplay: false,
        verificationStatus: outcome,
        message: reason,
        payment: updatedPayment,
        order: this.ordersService.formatOrder(hydratedOrder),
      };
    }

    if (outcome === 'REFUNDED') {
      const updatedPayment = await this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: PaymentStatus.REFUNDED,
          apv,
          gatewayStatusCode: statusCode || '4',
          gatewayStatusText: 'REFUNDED',
        },
      });
      const hydratedOrder = await this.loadHydratedOrder(orderId);
      return {
        idempotentReplay: false,
        verificationStatus: 'REFUNDED' as PayWayVerificationOutcome,
        message: 'Payment shows as refunded on ABA PayWay.',
        payment: updatedPayment,
        order: this.ordersService.formatOrder(hydratedOrder),
      };
    }

    // PENDING
    const updatedPayment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        gatewayStatusCode: statusCode || '2',
        gatewayStatusText: 'PENDING',
      },
    });
    const hydratedOrder = await this.loadHydratedOrder(orderId);

    return {
      idempotentReplay: false,
      verificationStatus: 'PENDING' as PayWayVerificationOutcome,
      message: 'Payment is still awaiting confirmation from ABA PayWay.',
      payment: updatedPayment,
      order: this.ordersService.formatOrder(hydratedOrder),
    };
  }

  private interpretOutcome(
    statusCode: string,
    statusText: string,
  ): PayWayVerificationOutcome {
    if (statusCode === '0' || statusCode === '00' || statusText === 'APPROVED') {
      return 'APPROVED';
    }
    if (statusCode === '3' || statusText === 'DECLINED' || statusText === 'FAILED') {
      return 'DECLINED';
    }
    if (statusCode === '7' || statusText === 'CANCELLED' || statusText === 'CANCELED') {
      return 'CANCELLED';
    }
    if (statusCode === '4' || statusText === 'REFUNDED') {
      return 'REFUNDED';
    }
    return 'PENDING';
  }

  private async finalizeApprovedTransaction(
    orderId: string,
    paymentId: string,
    tranId: string,
    gatewayStatusCode: string,
    gatewayStatusText: string,
    apv: string | null,
    txData: Record<string, unknown>,
  ) {
    const paywayEnv: PayWayEnvironment =
      this.configService.get<PayWayEnvironment>('payway.environment') ===
      'production'
        ? 'production'
        : 'sandbox';

    const txResult = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true },
      });

      const existingPayment = await tx.payment.findUniqueOrThrow({
        where: { id: paymentId },
      });

      if (
        order.status === OrderStatus.PAID &&
        existingPayment.status === PaymentStatus.SUCCEEDED
      ) {
        const full = await this.loadHydratedOrderTx(tx, orderId);
        return {
          lateOrderStatus: null as OrderStatus | null,
          existingMetadata: {},
          payload: {
            idempotentReplay: true,
            verificationStatus: 'APPROVED' as PayWayVerificationOutcome,
            message: 'Payment already confirmed and tickets issued.',
            payment: existingPayment,
            order: this.ordersService.formatOrder(full),
          },
        };
      }

      const existingMetadata =
        typeof existingPayment.metadata === 'object' &&
        existingPayment.metadata !== null
          ? (existingPayment.metadata as Record<string, unknown>)
          : {};

      if (order.status !== OrderStatus.PENDING) {
        return {
          lateOrderStatus: order.status,
          existingMetadata,
          payload: null,
        };
      }

      const now = new Date();
      const claimed = await tx.order.updateMany({
        where: {
          id: orderId,
          status: OrderStatus.PENDING,
        },
        data: {
          status: OrderStatus.PAID,
          paidAt: now,
          paymentReference: tranId,
        },
      });

      if (claimed.count !== 1) {
        const current = await this.loadHydratedOrderTx(tx, orderId);
        if (current.status === OrderStatus.PAID) {
          const latestPay = await tx.payment.findUniqueOrThrow({
            where: { id: paymentId },
          });
          return {
            lateOrderStatus: null as OrderStatus | null,
            existingMetadata,
            payload: {
              idempotentReplay: true,
              verificationStatus: 'APPROVED' as PayWayVerificationOutcome,
              message: 'Payment already confirmed and tickets issued.',
              payment: latestPay,
              order: this.ordersService.formatOrder(current),
            },
          };
        }
        throw new ConflictException(
          'Order could not be confirmed due to a concurrent state transition',
        );
      }

      const updatedPayment = await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: PaymentStatus.SUCCEEDED,
          providerReference: tranId,
          apv,
          gatewayStatusCode,
          gatewayStatusText,
          paidAt: now,
          metadata: {
            ...existingMetadata,
            gateway: 'ABA_PAYWAY',
            environment: paywayEnv,
            transactionDate:
              typeof txData.transaction_date === 'string'
                ? txData.transaction_date
                : null,
            bankName:
              typeof txData.bank_name === 'string' ? txData.bank_name : null,
            payerAccount:
              typeof txData.payer_account === 'string'
                ? txData.payer_account
                : null,
          },
        },
      });

      const ticketCount = await tx.ticket.count({ where: { orderId } });
      if (ticketCount === 0) {
        for (const item of order.items) {
          for (let i = 0; i < item.quantity; i++) {
            const ticketId = crypto.randomUUID();
            const ticketCode = generateTicketCode();
            const qrPayload = signTicketCredential(
              ticketId,
              ticketCode,
              this.qrSigningSecret,
            );
            const qrTokenHash = hashCredential(qrPayload);

            await tx.ticket.create({
              data: {
                id: ticketId,
                orderId,
                ticketTypeId: item.ticketTypeId,
                ticketCode,
                qrTokenHash,
                status: TicketStatus.VALID,
              },
            });
          }
        }
      }

      const fullOrder = await this.loadHydratedOrderTx(tx, orderId);
      return {
        lateOrderStatus: null as OrderStatus | null,
        existingMetadata,
        payload: {
          idempotentReplay: false,
          verificationStatus: 'APPROVED' as PayWayVerificationOutcome,
          message: 'ABA PayWay payment approved and QR passes issued.',
          payment: updatedPayment,
          order: this.ordersService.formatOrder(fullOrder),
        },
      };
    });

    if (txResult.lateOrderStatus) {
      await this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          apv,
          providerReference: tranId,
          gatewayStatusCode,
          gatewayStatusText: 'PAID_AFTER_EXPIRY',
          failureReason: `Approved by ABA PayWay while order was ${txResult.lateOrderStatus} — requires manual reconciliation or refund.`,
          metadata: {
            ...txResult.existingMetadata,
            environment: paywayEnv,
            requiresManualReconciliation: true,
          },
        },
      });
      this.logger.error(
        `CRITICAL: ABA PayWay approved tranId=${tranId} (apv=${apv}) for ${txResult.lateOrderStatus} order=${orderId}. Marked requiresManualReconciliation=true.`,
      );
      throw new ConflictException(
        `Order ${orderId} is ${txResult.lateOrderStatus} and cannot be fulfilled automatically`,
      );
    }

    const resultPayload = txResult.payload!;
    if (!resultPayload.idempotentReplay) {
      const hydrated = resultPayload.order as any;
      const recipientEmail = hydrated?.user?.email || hydrated?.guestEmail;
      if (recipientEmail && Array.isArray(hydrated?.tickets)) {
        void this.notificationsService?.sendOrderPaidEmail({
          orderId: hydrated.id,
          recipientEmail,
          buyerName: hydrated.guestName || hydrated.user?.firstName,
          totalAmount: String(hydrated.totalAmount),
          currency: hydrated.currency || 'USD',
          ticketCodes: hydrated.tickets.map((t: any) => t.ticketCode),
          eventTitle:
            hydrated.items?.[0]?.ticketType?.event?.title || 'Event Tickets',
        });
      }
    }

    return resultPayload;
  }

  private loadHydratedOrder(orderId: string) {
    return this.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
        items: { include: { ticketType: { include: { event: true } } } },
        payments: { orderBy: { createdAt: 'desc' } },
        tickets: {
          include: { ticketType: { include: { event: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  private loadHydratedOrderTx(tx: any, orderId: string) {
    return tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
        items: { include: { ticketType: { include: { event: true } } } },
        payments: { orderBy: { createdAt: 'desc' } },
        tickets: {
          include: { ticketType: { include: { event: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }
}

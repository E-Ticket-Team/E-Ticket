import { ConfigService } from '@nestjs/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as cookieParser from 'cookie-parser';
import * as crypto from 'crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { LoggingInterceptor } from '../src/common/interceptors/logging.interceptor';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { PayWayHttpClient } from '../src/modules/payments/payway-http.client';
import { PrismaService } from '../src/modules/prisma/prisma.service';

describe('Universal E-Ticketing Platform (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const uniqueSuffix = Date.now().toString();
  const organizerEmail = `org-${uniqueSuffix}@eticket.com`;
  const customerEmail = `cust-${uniqueSuffix}@eticket.com`;
  const scannerEmail = `scan-${uniqueSuffix}@eticket.com`;
  const adminEmail = `admin-e2e-${uniqueSuffix}@eticket.com`;
  const guestBuyerEmail = `guest-${uniqueSuffix}@gmail.com`;
  const recipientEmail = `recipient-${uniqueSuffix}@eticket.com`;
  const waitlistEmail = `waitlist-${uniqueSuffix}@eticket.com`;
  const password = 'Password123!';

  let organizerToken: string;
  let organizerId: string;
  let customerToken: string;
  let customerCookie: string[];
  let scannerToken: string;
  let adminToken: string;

  let createdEventId: string;
  let vipTierId: string;
  let regularTierId: string;
  let orderId: string;
  let issuedTicketCode: string;
  let issuedQrPayload: string;
  let secondTicketCode: string;

  const mockPayWayHttpClient = {
    checkTransaction: jest.fn(),
  };

  beforeAll(async () => {
    process.env.PAYWAY_MERCHANT_ID ||= 'ec_e2e_merchant';
    process.env.PAYWAY_API_KEY ||= 'e2e_test_payway_hmac_key_512';
    process.env.PAYWAY_PURCHASE_URL ||=
      'https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/purchase';
    process.env.PAYWAY_CHECK_TRANSACTION_URL ||=
      'https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/check-transaction-2';
    process.env.PAYWAY_ENABLED_CURRENCIES ||= 'USD';
    process.env.PAYWAY_ENABLE_PAYMENT_GATE ||= 'false';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PayWayHttpClient)
      .useValue(mockPayWayHttpClient)
      .compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['health', ''] });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter(), new HttpExceptionFilter());
    app.useGlobalInterceptors(
      new LoggingInterceptor(),
      new TransformInterceptor(),
    );

    await app.init();
    prisma = app.get(PrismaService);

    const hashedAdminPassword = await bcrypt.hash(password, 10);
    await prisma.user.create({
      data: {
        email: adminEmail,
        password: hashedAdminPassword,
        firstName: 'E2E',
        lastName: 'Admin',
        role: Role.ADMIN,
        isActive: true,
      },
    });
  });

  afterAll(async () => {
    if (createdEventId) {
      await prisma.eventScanner.deleteMany({ where: { eventId: createdEventId } });
      await prisma.waitlistEntry.deleteMany({ where: { eventId: createdEventId } });
    }
    await prisma.ticket.deleteMany({
      where: {
        OR: [
          {
            order: {
              user: {
                email: { in: [customerEmail, organizerEmail, scannerEmail, recipientEmail] },
              },
            },
          },
          {
            order: {
              guestEmail: guestBuyerEmail,
            },
          },
          {
            transferredToEmail: recipientEmail,
          },
        ],
      },
    });
    await prisma.payment.deleteMany({
      where: {
        OR: [
          { order: { user: { email: { in: [customerEmail, organizerEmail] } } } },
          { order: { guestEmail: guestBuyerEmail } },
        ],
      },
    });
    await prisma.order.deleteMany({
      where: {
        OR: [
          { user: { email: { in: [customerEmail, organizerEmail] } } },
          { guestEmail: guestBuyerEmail },
        ],
      },
    });
    if (createdEventId) {
      await prisma.promoCode.deleteMany({ where: { eventId: createdEventId } });
      await prisma.event.deleteMany({ where: { id: createdEventId } });
    }
    await prisma.auditLog.deleteMany({
      where: {
        actor: {
          email: {
            in: [customerEmail, organizerEmail, scannerEmail, adminEmail, recipientEmail],
          },
        },
      },
    });
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [
            customerEmail,
            organizerEmail,
            scannerEmail,
            adminEmail,
            recipientEmail,
          ],
        },
      },
    });
    await app.close();
  });

  it('/health (GET) should return 200 and healthy status', () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('ok');
        expect(res.body.database.status).toBe('up');
      });
  });

  it('rejects self-registration as ADMIN or SCANNER', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `evil-${uniqueSuffix}@eticket.com`,
        password,
        role: 'ADMIN',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `evil2-${uniqueSuffix}@eticket.com`,
        password,
        role: 'SCANNER',
      })
      .expect(400);
  });

  it('registers & logs in organizer, customer, admin, and scanner', async () => {
    const orgReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/organization')
      .send({
        email: organizerEmail,
        password,
        organizationName: 'E2E Live Events Co.',
        firstName: 'Org',
        lastName: 'Lead',
      })
      .expect(201);

    expect(orgReg.body.data.user.role).toBe('ORGANIZER');
    organizerId = orgReg.body.data.user.id;

    const orgLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: organizerEmail, password })
      .expect(200);
    organizerToken = orgLogin.body.data.accessToken;

    const custReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: customerEmail,
        password,
        firstName: 'Test',
        lastName: 'Buyer',
      })
      .expect(201);
    expect(custReg.body.data.user.role).toBe('CUSTOMER');

    const custLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: customerEmail, password })
      .expect(200);
    customerToken = custLogin.body.data.accessToken;
    const rawSetCookie = custLogin.headers['set-cookie'];
    customerCookie = Array.isArray(rawSetCookie) ? rawSetCookie : [rawSetCookie];
    expect(customerCookie[0]).toBeDefined();

    // Verify HttpOnly cookie works on /auth/me without Authorization header
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', customerCookie)
      .expect(200)
      .expect((res) => {
        expect(res.body.data.email).toBe(customerEmail);
      });

    // Login as E2E admin to create/promote a dedicated E2E scanner account
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password })
      .expect(200);
    adminToken = adminLogin.body.data.accessToken;

    const scanUser = await request(app.getHttpServer())
      .post('/api/v1/auth/register/customer')
      .send({
        email: scannerEmail,
        password,
        firstName: 'Gate',
        lastName: 'Operator',
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${scanUser.body.data.user.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'SCANNER' })
      .expect(200);

    const scanLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: scannerEmail, password })
      .expect(200);
    scannerToken = scanLogin.body.data.accessToken;
  });

  it('enforces RBAC on event creation, draft visibility, and tier setup', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/events')
      .send({
        title: 'Unauthenticated Event',
        venue: 'Nowhere',
        startDate: '2027-01-10T10:00:00Z',
        endDate: '2027-01-10T20:00:00Z',
      })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        title: 'Customer Forbidden Event',
        venue: 'Nowhere',
        startDate: '2027-01-10T10:00:00Z',
        endDate: '2027-01-10T20:00:00Z',
      })
      .expect(403);

    const created = await request(app.getHttpServer())
      .post('/api/v1/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: `E2E Summit ${uniqueSuffix}`,
        description: 'Automated lifecycle verification summit',
        category: 'Technology',
        venue: 'Grand Arena',
        location: 'Phnom Penh',
        startDate: '2027-01-10T10:00:00Z',
        endDate: '2027-01-10T20:00:00Z',
        status: 'DRAFT',
      })
      .expect(201);

    createdEventId = created.body.data.id;
    expect(created.body.data.organizerId).toBe(organizerId);

    // Draft event must not be visible publicly
    await request(app.getHttpServer())
      .get(`/api/v1/events/${createdEventId}`)
      .expect(404);

    // Create VIP (qty 3) and Regular (qty 5) ticket types
    const vip = await request(app.getHttpServer())
      .post('/api/v1/tickets/types')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        eventId: createdEventId,
        name: 'VIP Pass',
        price: 50,
        totalQuantity: 3,
      })
      .expect(201);
    vipTierId = vip.body.data.id;

    const regular = await request(app.getHttpServer())
      .post('/api/v1/tickets/types')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        eventId: createdEventId,
        name: 'Regular Pass',
        price: 20,
        totalQuantity: 5,
      })
      .expect(201);
    regularTierId = regular.body.data.id;

    // Publish event
    await request(app.getHttpServer())
      .patch(`/api/v1/events/${createdEventId}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ status: 'PUBLISHED' })
      .expect(200);

    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/events?search=${uniqueSuffix}&page=1&limit=10`)
      .expect(200);
    expect(listRes.body.data.items.length).toBe(1);
    expect(listRes.body.data.meta.total).toBe(1);
  });

  it('handles atomic order creation, overselling rejection, mock payment, idempotency, and ticket issuance', async () => {
    // Attempt to buy more than available inventory (4 > 3 VIP)
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ items: [{ ticketTypeId: vipTierId, quantity: 4 }] })
      .expect(409);

    // Reserve 2 VIP + 1 Regular = $120.00
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [
          { ticketTypeId: vipTierId, quantity: 2 },
          { ticketTypeId: regularTierId, quantity: 1 },
        ],
      })
      .expect(201);

    orderId = orderRes.body.data.id;
    expect(orderRes.body.data.status).toBe('PENDING');
    expect(orderRes.body.data.totalAmount).toBe('120');

    // Simulate failed payment first (order stays PENDING, no tickets issued)
    const failedPay = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/payment`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        provider: 'MOCK',
        idempotencyKey: `idem-fail-${uniqueSuffix}`,
        simulateOutcome: 'FAILED',
      })
      .expect(200);

    expect(failedPay.body.data.payment.status).toBe('FAILED');
    expect(failedPay.body.data.order.status).toBe('PENDING');
    expect(failedPay.body.data.order.tickets.length).toBe(0);

    // Confirm payment with idempotency key
    const idemSuccess = `idem-ok-${uniqueSuffix}`;
    const payRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/payment`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        provider: 'MOCK',
        idempotencyKey: idemSuccess,
        simulateOutcome: 'SUCCEEDED',
      })
      .expect(200);

    expect(payRes.body.data.idempotentReplay).toBe(false);
    expect(payRes.body.data.order.status).toBe('PAID');
    expect(payRes.body.data.order.tickets.length).toBe(3);

    // Replay identical payment request -> must NOT duplicate tickets
    const replayRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/payment`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        provider: 'MOCK',
        idempotencyKey: idemSuccess,
        simulateOutcome: 'SUCCEEDED',
      })
      .expect(200);

    expect(replayRes.body.data.idempotentReplay).toBe(true);
    expect(replayRes.body.data.order.tickets.length).toBe(3);

    // Verify customer's My Tickets wallet
    const myTickets = await request(app.getHttpServer())
      .get('/api/v1/tickets/my')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const eventTickets = myTickets.body.data.filter(
      (t: any) => t.ticketType.eventId === createdEventId,
    );
    expect(eventTickets.length).toBe(3);
    issuedTicketCode = eventTickets[0].ticketCode;
    issuedQrPayload = eventTickets[0].qrPayload;
    secondTicketCode = eventTickets[1].ticketCode;
    expect(issuedQrPayload).toContain('ETK1.');
  });

  it('prevents overselling under concurrent requests and releases inventory on order cancel', async () => {
    // Only 1 VIP left; launch 2 concurrent orders requesting 1 VIP each
    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ ticketTypeId: vipTierId, quantity: 1 }] }),
      request(app.getHttpServer())
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ ticketTypeId: vipTierId, quantity: 1 }] }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winningOrderId = r1.status === 201 ? r1.body.data.id : r2.body.data.id;

    // Cancel pending order -> releases the 1 VIP back to inventory
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${winningOrderId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'E2E release test' })
      .expect(200);

    const tiers = await request(app.getHttpServer())
      .get(`/api/v1/tickets/types/event/${createdEventId}`)
      .expect(200);
    const vipAfter = tiers.body.data.find((t: any) => t.id === vipTierId);
    expect(vipAfter.remainingQuantity).toBe(1);
  });

  it('validates webhook signatures and rejects invalid signatures', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook')
      .send({
        orderId,
        provider: 'MOCK',
        idempotencyKey: `wh-${uniqueSuffix}`,
        providerReference: `WH-REF-${uniqueSuffix}`,
        status: 'SUCCEEDED',
      })
      .expect(401);

    const qrSecret =
      process.env.QR_SIGNING_SECRET ||
      process.env.JWT_SECRET ||
      'eticket-qr-signing-secret-change-in-production-2026';
    const providerReference = `WH-REF-${uniqueSuffix}`;
    const validSig = crypto
      .createHmac('sha256', qrSecret)
      .update(`${orderId}:${providerReference}:SUCCEEDED`)
      .digest('hex');

    await request(app.getHttpServer())
      .post('/api/v1/payments/webhook')
      .set('x-webhook-signature', validSig)
      .send({
        orderId,
        provider: 'MOCK',
        idempotencyKey: `wh-${uniqueSuffix}`,
        providerReference,
        status: 'SUCCEEDED',
      })
      .expect(200);
  });

  it('authorizes scanner, validates QR once, rejects duplicates & concurrent scans, and verifies organizer analytics', async () => {
    // Unassigned scanner must be rejected
    await request(app.getHttpServer())
      .post('/api/v1/tickets/validate')
      .set('Authorization', `Bearer ${scannerToken}`)
      .send({ ticketCode: issuedQrPayload })
      .expect(403);

    // Organizer assigns scanner to event
    await request(app.getHttpServer())
      .post(`/api/v1/organizer/events/${createdEventId}/scanners`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ email: scannerEmail })
      .expect(201);

    // Scanner checks in first ticket via signed ETK1 QR payload
    const firstScan = await request(app.getHttpServer())
      .post('/api/v1/tickets/validate')
      .set('Authorization', `Bearer ${scannerToken}`)
      .send({ ticketCode: issuedQrPayload, eventId: createdEventId })
      .expect(200);
    expect(firstScan.body.data.valid).toBe(true);
    expect(firstScan.body.data.ticket.status).toBe('USED');

    // Duplicate scan rejected with 409
    await request(app.getHttpServer())
      .post('/api/v1/tickets/validate')
      .set('Authorization', `Bearer ${scannerToken}`)
      .send({ ticketCode: issuedTicketCode })
      .expect(409);

    // Simultaneous double-scan on second ticket -> strictly one 200 and one 409
    const [s1, s2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/tickets/validate')
        .set('Authorization', `Bearer ${scannerToken}`)
        .send({ ticketCode: secondTicketCode }),
      request(app.getHttpServer())
        .post('/api/v1/tickets/validate')
        .set('Authorization', `Bearer ${scannerToken}`)
        .send({ ticketCode: secondTicketCode }),
    ]);
    expect([s1.status, s2.status].sort()).toEqual([200, 409]);

    // Organizer analytics & attendees verification
    const analytics = await request(app.getHttpServer())
      .get(`/api/v1/organizer/events/${createdEventId}/analytics`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .expect(200);
    expect(analytics.body.data.summary.ticketsSold).toBe(3);
    expect(analytics.body.data.summary.checkIns).toBe(2);
    expect(analytics.body.data.summary.netRevenue).toBe('120.00');

    const attendees = await request(app.getHttpServer())
      .get(`/api/v1/organizer/events/${createdEventId}/attendees`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .expect(200);
    expect(attendees.body.data.length).toBe(3);

    // Customer denied organizer & admin endpoints
    await request(app.getHttpServer())
      .get('/api/v1/organizer/dashboard')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });

  it('allows guest buyers to reserve, pay, and receive QR passes without logging in while enforcing guest token access', async () => {
    // Reject guest order missing guestEmail/guestName
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send({ items: [{ ticketTypeId: regularTierId, quantity: 1 }] })
      .expect(400);

    // Reserve ticket as guest (no JWT / cookie)
    const guestOrderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send({
        items: [{ ticketTypeId: regularTierId, quantity: 1 }],
        guestName: 'Guest Visitor',
        guestEmail: guestBuyerEmail,
      })
      .expect(201);

    const guestOrderId = guestOrderRes.body.data.id;
    const guestToken = guestOrderRes.body.data.guestToken;
    expect(guestToken).toBeTruthy();
    expect(guestOrderRes.body.data.guestTokenHash).toBeUndefined();

    // Reject unauthenticated order lookup without token
    await request(app.getHttpServer())
      .get(`/api/v1/orders/${guestOrderId}`)
      .expect(401);

    // Complete payment as guest with x-guest-token
    const payRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${guestOrderId}/payment`)
      .set('x-guest-token', guestToken)
      .send({
        provider: 'MOCK',
        idempotencyKey: `guest-pay-${uniqueSuffix}`,
        simulateOutcome: 'SUCCEEDED',
      })
      .expect(200);

    expect(payRes.body.data.order.status).toBe('PAID');
    expect(payRes.body.data.order.tickets).toHaveLength(1);
    expect(payRes.body.data.order.tickets[0].qrPayload).toMatch(/^ETK1\./);

    // Deterministic non-UUIDv4 tier IDs also pass DTO validation (self-contained for empty CI DBs)
    const deterministicTierId = `c0000000-0000-0000-0000-${uniqueSuffix
      .slice(-12)
      .padStart(12, '0')}`;
    await prisma.ticketType.create({
      data: {
        id: deterministicTierId,
        eventId: createdEventId,
        name: 'Deterministic Non-V4 UUID Tier',
        price: 15,
        totalQuantity: 10,
        remainingQuantity: 10,
      },
    });
    const seededOrderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send({
        items: [{ ticketTypeId: deterministicTierId, quantity: 1 }],
        guestName: 'Seeded Buyer',
        guestEmail: guestBuyerEmail,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${seededOrderRes.body.data.id}/cancel`)
      .set('x-guest-token', seededOrderRes.body.data.guestToken)
      .send({ reason: 'E2E cleanup' })
      .expect(200);
  });

  it('prepares signed ABA PayWay checkout from PostgreSQL catalog prices, rejects client tampering & disabled currencies, and protects secrets', async () => {
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ ticketTypeId: regularTierId, quantity: 2 }],
      })
      .expect(201);

    const pwOrderId = orderRes.body.data.id;
    const expectedTotal = Number(orderRes.body.data.totalAmount).toFixed(2);

    // Reject client-tampered price/amount fields via strict DTO validation
    await request(app.getHttpServer())
      .post('/api/v1/payments/payway/prepare')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: pwOrderId,
        amount: '0.01',
      })
      .expect(400);

    // Reject disabled currency (KHR when merchant profile is USD-only)
    await request(app.getHttpServer())
      .post('/api/v1/payments/payway/prepare')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: pwOrderId,
        currency: 'KHR',
      })
      .expect(400);

    // Prepare signed ABA PayWay checkout payload
    const prepRes = await request(app.getHttpServer())
      .post('/api/v1/payments/payway/prepare')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        orderId: pwOrderId,
        currency: 'USD',
        firstname: 'E2E',
        lastname: 'Buyer',
      })
      .expect(200);

    const payload = prepRes.body.data;
    expect(payload.purchaseUrl).toBe(
      'https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/purchase',
    );
    expect(payload.tranId).toBeTruthy();
    expect(payload.formFields.amount).toBe(expectedTotal);
    expect(payload.formFields.shipping).toBe('0.00');
    expect(payload.formFields.payment_option).toBe('');
    const enablePaymentGate =
      app.get(ConfigService).get<boolean>('payway.enablePaymentGate') === true;
    if (enablePaymentGate) {
      expect(payload.formFields.payment_gate).toBe('0');
    } else {
      expect(payload.formFields.payment_gate).toBeUndefined();
    }
    const configuredApiKey =
      app.get(ConfigService).get<string>('payway.apiKey') ||
      process.env.PAYWAY_API_KEY;
    if (configuredApiKey) {
      expect(JSON.stringify(prepRes.body)).not.toContain(configuredApiKey);
    }

    // Verify exact 24-field Purchase HMAC-SHA512 digest
    const ff = payload.formFields;
    const digestInput =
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
      .createHmac('sha512', process.env.PAYWAY_API_KEY!)
      .update(digestInput)
      .digest('base64');
    expect(ff.hash).toBe(expectedHash);

    // Verify DB record stores tranId safely with zero secret/hash leakage in metadata
    const dbPayment = await prisma.payment.findUnique({
      where: { tranId: payload.tranId },
    });
    expect(dbPayment).toBeTruthy();
    const metaJson = JSON.stringify(dbPayment?.metadata ?? {});
    expect(metaJson).not.toContain(process.env.PAYWAY_API_KEY);
    expect(metaJson).not.toContain(process.env.PAYWAY_MERCHANT_ID);
    expect(metaJson).not.toContain(ff.hash);

    // Explicit error when placeholder/unconfigured credentials are active
    const configSvc = app.get(ConfigService);
    const originalGet = configSvc.get.bind(configSvc);
    const cfgSpy = jest
      .spyOn(configSvc, 'get')
      .mockImplementation((key: string, defaultValue?: any) => {
        if (key === 'payway') {
          return {
            merchantId: 'your_sandbox_merchant_id',
            apiKey: 'your_sandbox_api_key',
            purchaseUrl: process.env.PAYWAY_PURCHASE_URL,
            checkTransactionUrl: process.env.PAYWAY_CHECK_TRANSACTION_URL,
            callbackUrl: '',
            enabledCurrencies: ['USD'],
            enablePaymentGate: false,
          };
        }
        return originalGet(key, defaultValue);
      });

    try {
      await request(app.getHttpServer())
        .post('/api/v1/payments/payway/prepare')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ orderId: pwOrderId })
        .expect(503);
    } finally {
      cfgSpy.mockRestore();
    }
  });

  it('verifies ABA PayWay status via mocked check-transaction-2 across /verify and /callback idempotently', async () => {
    mockPayWayHttpClient.checkTransaction.mockReset();

    const prepRes = await request(app.getHttpServer())
      .post('/api/v1/payments/payway/prepare')
      .send({
        items: [{ ticketTypeId: regularTierId, quantity: 1 }],
        guestName: 'PayWay Guest Buyer',
        guestEmail: guestBuyerEmail,
        guestPhone: '+85512999888',
        currency: 'USD',
      })
      .expect(200);

    const gwOrderId = prepRes.body.data.order.id;
    const gwGuestToken = prepRes.body.data.order.guestToken;
    const tranId = prepRes.body.data.tranId;
    const totalAmountNum = Number(prepRes.body.data.order.totalAmount);

    expect(gwGuestToken).toBeTruthy();

    // 1. Return check while PayWay reports PENDING (status 2)
    mockPayWayHttpClient.checkTransaction.mockResolvedValueOnce({
      status: { code: '00', message: 'Success' },
      data: {
        tran_id: tranId,
        payment_status_code: 2,
        payment_status: 'PENDING',
        total_amount: totalAmountNum,
        currency: 'USD',
      },
    });

    const pendingRes = await request(app.getHttpServer())
      .post('/api/v1/payments/payway/verify')
      .set('x-guest-token', gwGuestToken)
      .send({ orderId: gwOrderId, tranId })
      .expect(200);

    expect(pendingRes.body.data.verificationStatus).toBe('PENDING');
    expect(pendingRes.body.data.order.status).toBe('PENDING');
    expect(pendingRes.body.data.order.tickets).toHaveLength(0);

    // 2. Pushback callback triggers server-side check-transaction-2 -> APPROVED
    mockPayWayHttpClient.checkTransaction.mockResolvedValueOnce({
      status: { code: '00', message: 'Success' },
      data: {
        tran_id: tranId,
        payment_status_code: 0,
        payment_status: 'APPROVED',
        apv: 'E2EAPV99',
        total_amount: totalAmountNum,
        currency: 'USD',
        bank_name: 'ABA Bank',
      },
    });

    const callbackRes = await request(app.getHttpServer())
      .post('/api/v1/payments/payway/callback')
      .send({
        tran_id: tranId,
        apv: 'SPOOF_IGNORED',
        status: '0',
      })
      .expect(200);

    expect(callbackRes.body.data.verificationStatus).toBe('APPROVED');
    expect(callbackRes.body.data.idempotentReplay).toBe(false);
    expect(callbackRes.body.data.payment.apv).toBe('E2EAPV99');
    expect(callbackRes.body.data.order.status).toBe('PAID');
    expect(callbackRes.body.data.order.tickets).toHaveLength(1);
    expect(callbackRes.body.data.order.tickets[0].qrPayload).toMatch(/^ETK1\./);
    expect(mockPayWayHttpClient.checkTransaction).toHaveBeenCalledTimes(2);

    // 3. Replaying verify & callback stays idempotent with zero duplicate HTTP checks or tickets
    const replayVerifyRes = await request(app.getHttpServer())
      .post('/api/v1/payments/payway/verify')
      .set('x-guest-token', gwGuestToken)
      .send({ orderId: gwOrderId, tranId })
      .expect(200);

    expect(replayVerifyRes.body.data.idempotentReplay).toBe(true);
    expect(replayVerifyRes.body.data.order.tickets).toHaveLength(1);

    const replayCallbackRes = await request(app.getHttpServer())
      .post('/api/v1/payments/payway/callback')
      .send({
        tran_id: tranId,
        status: '0',
        merchant_id: 'ec_test',
        hash: 'ignored-because-check-transaction-is-authoritative',
        currency: 'USD',
        amount: totalAmountNum,
      })
      .expect(200);

    expect(replayCallbackRes.body.data.idempotentReplay).toBe(true);
    expect(mockPayWayHttpClient.checkTransaction).toHaveBeenCalledTimes(2);
  });

  it('enforces Phase 1 production hardening checks: scanner purchase block, DTO query validation, non-v4 UUID team assignment, and unauthenticated mine query', async () => {
    // Unauthenticated ?mine=true returns 401 instead of 403
    await request(app.getHttpServer())
      .get('/api/v1/events?mine=true')
      .expect(401);

    // Scanner cannot place ticket orders
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${scannerToken}`)
      .send({ items: [{ ticketTypeId: regularTierId, quantity: 1 }] })
      .expect(403);

    // Admin query DTO validation rejects malformed page parameter
    await request(app.getHttpServer())
      .get('/api/v1/admin/orders?page=not-a-number')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    // Organizer team assignment accepts canonical non-v4 event UUIDs
    const seededStyleEvent = await prisma.event.create({
      data: {
        id: `b0000000-0000-0000-0000-${uniqueSuffix.slice(-12).padStart(12, '0')}`,
        title: 'Deterministic Event For Team Test',
        venue: 'Koh Pich',
        startDate: new Date(Date.now() + 86400000),
        endDate: new Date(Date.now() + 90000000),
        status: 'PUBLISHED',
        organizerId: (await prisma.user.findUniqueOrThrow({ where: { email: organizerEmail } })).id,
      },
    });

    await request(app.getHttpServer())
      .post('/api/v1/organizer/team')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        email: scannerEmail,
        eventIds: [seededStyleEvent.id],
      })
      .expect(201);

    await prisma.event.delete({ where: { id: seededStyleEvent.id } });
  });

  it('supports Phase 4 promo codes, $0 free confirmation, waitlist signup, ticket transfer with QR rotation, CSV export escaping, and audit logs', async () => {
    const saveCode = `SAVE20E2E${uniqueSuffix.slice(-4)}`;
    const freeCode = `FREE100E2E${uniqueSuffix.slice(-4)}`;

    const phase4TierRes = await request(app.getHttpServer())
      .post('/api/v1/tickets/types')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        eventId: createdEventId,
        name: 'Phase 4 Promo Tier',
        price: 25,
        totalQuantity: 20,
      })
      .expect(201);
    const phase4TierId = phase4TierRes.body.data.id;

    // 1. Organizer creates a 20%-off (maxUses=1) and a 100%-off promo code
    await request(app.getHttpServer())
      .post('/api/v1/promos')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        code: saveCode,
        discountType: 'PERCENTAGE',
        discountValue: 20,
        eventId: createdEventId,
        maxUses: 1,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/promos')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        code: freeCode,
        discountType: 'PERCENTAGE',
        discountValue: 100,
        eventId: createdEventId,
      })
      .expect(201);

    // 2. Public preview validates discount amount accurately
    const previewRes = await request(app.getHttpServer())
      .post('/api/v1/promos/validate')
      .send({
        code: saveCode,
        items: [{ ticketTypeId: phase4TierId, quantity: 1 }],
      })
      .expect(200);

    expect(previewRes.body.data.valid).toBe(true);
    expect(Number(previewRes.body.data.discountAmount)).toBeGreaterThan(0);

    // 3. Cancel pending order restores promo maxUses quota
    const promoOrderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ ticketTypeId: phase4TierId, quantity: 1 }],
        promoCode: saveCode,
      })
      .expect(201);

    // Second order while maxUses=1 is exhausted -> 409 Conflict
    await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ ticketTypeId: phase4TierId, quantity: 1 }],
        promoCode: saveCode,
      })
      .expect(409);

    // Cancelling releases both inventory and promo redemption slot
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${promoOrderRes.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Release promo slot test' })
      .expect(200);

    const reusedPromoOrder = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ ticketTypeId: phase4TierId, quantity: 1 }],
        promoCode: saveCode,
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${reusedPromoOrder.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Cleanup' })
      .expect(200);

    // 4. 100%-off promo -> $0 totalAmount -> confirm-free issues ticket immediately
    const freeOrderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        items: [{ ticketTypeId: phase4TierId, quantity: 1 }],
        promoCode: freeCode,
      })
      .expect(201);

    expect(Number(freeOrderRes.body.data.totalAmount)).toBe(0);

    const confirmedFreeRes = await request(app.getHttpServer())
      .post(`/api/v1/orders/${freeOrderRes.body.data.id}/confirm-free`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(confirmedFreeRes.body.data.status).toBe('PAID');
    expect(confirmedFreeRes.body.data.tickets).toHaveLength(1);
    const originalTicketId = confirmedFreeRes.body.data.tickets[0].id;
    const originalQrPayload = confirmedFreeRes.body.data.tickets[0].qrPayload;

    // 5. Transfer ticket to registered recipient -> rotates QR & invalidates old pass
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: recipientEmail,
        password,
        firstName: 'Recipient',
        lastName: 'Buyer',
      })
      .expect(201);

    const recipientLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: recipientEmail, password })
      .expect(200);
    const recipientToken = recipientLogin.body.data.accessToken;

    const transferRes = await request(app.getHttpServer())
      .post(`/api/v1/tickets/${originalTicketId}/transfer`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ recipientEmail, recipientName: 'Recipient Buyer' })
      .expect(200);

    expect(transferRes.body.data.transferred).toBe(true);
    expect(transferRes.body.data.ticket.qrPayload).not.toBe(originalQrPayload);

    // Old QR pass fails gate validation after transfer
    await request(app.getHttpServer())
      .post('/api/v1/tickets/validate')
      .set('Authorization', `Bearer ${scannerToken}`)
      .send({ ticketCode: originalQrPayload })
      .expect(404);

    // Recipient sees transferred ticket in wallet
    const recipientWalletRes = await request(app.getHttpServer())
      .get('/api/v1/tickets/my')
      .set('Authorization', `Bearer ${recipientToken}`)
      .expect(200);
    expect(
      recipientWalletRes.body.data.some((t: any) => t.id === originalTicketId),
    ).toBe(true);

    // 6. Waitlist signup on sold-out tier
    const soldOutTier = await prisma.ticketType.create({
      data: {
        eventId: createdEventId,
        name: 'Sold Out Tier',
        price: '15.00',
        totalQuantity: 1,
        remainingQuantity: 0,
      },
    });

    await request(app.getHttpServer())
      .post(`/api/v1/events/${createdEventId}/waitlist`)
      .send({
        ticketTypeId: soldOutTier.id,
        email: waitlistEmail,
        name: 'Waitlist Fan',
      })
      .expect(200);

    const waitlistListRes = await request(app.getHttpServer())
      .get(`/api/v1/organizer/events/${createdEventId}/waitlist`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .expect(200);

    expect(
      waitlistListRes.body.data.some((w: any) => w.email === waitlistEmail),
    ).toBe(true);

    // 7. Formula-injected guest buyer name is neutralized in Organizer Orders CSV export
    const csvProbeOrder = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send({
        items: [{ ticketTypeId: phase4TierId, quantity: 1 }],
        guestName: '=CMD("calc")',
        guestEmail: guestBuyerEmail,
      })
      .expect(201);

    const csvRes = await request(app.getHttpServer())
      .get('/api/v1/organizer/orders/export')
      .set('Authorization', `Bearer ${organizerToken}`)
      .expect(200);

    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('\'=CMD(');

    await request(app.getHttpServer())
      .post(`/api/v1/orders/${csvProbeOrder.body.data.id}/cancel`)
      .set('x-guest-token', csvProbeOrder.body.data.guestToken)
      .send({ reason: 'Cleanup CSV order' })
      .expect(200);

    // 8. Admin audit log records Phase 4 sensitive actions
    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs?action=TICKET_TRANSFERRED')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(auditRes.body.data.items.length).toBeGreaterThanOrEqual(1);
    expect(auditRes.body.data.items[0].action).toBe('TICKET_TRANSFERRED');
  });
});

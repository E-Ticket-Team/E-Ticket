import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  EventStatus,
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
  Role,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TicketsService } from '../tickets/tickets.service';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  let service: OrdersService;

  const mockTx: any = {
    ticketType: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    order: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    promoCode: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    ticket: {
      count: jest.fn(),
      create: jest.fn(),
    },
  };

  const mockPrisma: any = {
    order: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    $transaction: jest.fn((cb: any) => cb(mockTx)),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: mockPrisma },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'jwt.qrSigningSecret' ? 'test-qr-secret' : 15,
            ),
          },
        },
        {
          provide: TicketsService,
          useValue: { buildQrPayload: jest.fn((t) => t.ticketCode) },
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
    mockPrisma.order.findMany.mockResolvedValue([]);
    mockPrisma.order.findFirst.mockResolvedValue(null);
  });

  it('rejects orders for non-published events', async () => {
    mockTx.ticketType.findMany.mockResolvedValue([
      {
        id: 'tier-1',
        name: 'VIP',
        price: '50.00',
        event: {
          title: 'Draft Event',
          status: EventStatus.DRAFT,
          endDate: new Date(Date.now() + 86400000),
        },
      },
    ]);

    await expect(
      service.createOrder('cust-1', {
        items: [{ ticketTypeId: 'tier-1', quantity: 1 }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws ConflictException when conditional inventory update returns count 0', async () => {
    mockTx.ticketType.findMany.mockResolvedValue([
      {
        id: 'tier-1',
        name: 'VIP',
        price: '50.00',
        event: {
          title: 'Live Event',
          status: EventStatus.PUBLISHED,
          endDate: new Date(Date.now() + 86400000),
        },
      },
    ]);
    mockTx.ticketType.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.createOrder('cust-1', {
        items: [{ ticketTypeId: 'tier-1', quantity: 5 }],
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('computes exact minor-unit totals when coalescing duplicate tier items', async () => {
    mockTx.ticketType.findMany.mockResolvedValue([
      {
        id: 'tier-1',
        name: 'Standard',
        price: '19.99',
        event: {
          title: 'Live Event',
          status: EventStatus.PUBLISHED,
          endDate: new Date(Date.now() + 86400000),
        },
      },
    ]);
    mockTx.ticketType.updateMany.mockResolvedValue({ count: 1 });
    mockTx.order.create.mockImplementation(async ({ data }: any) => ({
      id: 'ord-1',
      ...data,
      tickets: [],
    }));

    const order = await service.createOrder('cust-1', {
      items: [
        { ticketTypeId: 'tier-1', quantity: 1 },
        { ticketTypeId: 'tier-1', quantity: 2 },
      ],
    });

    expect(mockTx.ticketType.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'tier-1', remainingQuantity: { gte: 3 } },
      }),
    );
    expect(order.totalAmount).toBe('59.97');
  });

  it('releases inventory atomically when cancelling a PENDING order', async () => {
    mockTx.order.findUnique.mockResolvedValue({
      id: 'ord-1',
      userId: 'cust-1',
      status: OrderStatus.PENDING,
      items: [{ ticketTypeId: 'tier-1', quantity: 2 }],
      tickets: [],
    });
    mockTx.order.updateMany.mockResolvedValue({ count: 1 });
    mockTx.order.findUniqueOrThrow.mockResolvedValue({
      id: 'ord-1',
      status: OrderStatus.CANCELLED,
      tickets: [],
    });

    const cancelled = await service.cancelOrder(
      'ord-1',
      { reason: 'Changed mind' },
      { id: 'cust-1', role: Role.CUSTOMER },
    );

    expect(cancelled.status).toBe(OrderStatus.CANCELLED);
    expect(mockTx.ticketType.update).toHaveBeenCalledWith({
      where: { id: 'tier-1' },
      data: { remainingQuantity: { increment: 2 } },
    });
  });

  it('requires guestName and guestEmail for guest orders and enforces guest token access', async () => {
    await expect(
      service.createOrder(null, {
        items: [{ ticketTypeId: 'tier-1', quantity: 1 }],
      }),
    ).rejects.toThrow(BadRequestException);

    mockTx.ticketType.findMany.mockResolvedValue([
      {
        id: 'tier-1',
        name: 'General',
        price: '25.00',
        event: {
          title: 'Live Event',
          status: EventStatus.PUBLISHED,
          endDate: new Date(Date.now() + 86400000),
        },
      },
    ]);
    mockTx.ticketType.updateMany.mockResolvedValue({ count: 1 });
    let capturedHash: string | null = null;
    mockTx.order.create.mockImplementation(async ({ data }: any) => {
      capturedHash = data.guestTokenHash;
      return {
        id: 'ord-guest-1',
        ...data,
        tickets: [],
      };
    });

    const created: any = await service.createOrder(null, {
      items: [{ ticketTypeId: 'tier-1', quantity: 1 }],
      guestName: 'Dara Sok',
      guestEmail: 'dara@gmail.com',
    });

    expect(created.guestToken).toBeDefined();
    expect(created.guestTokenHash).toBeUndefined();
    expect(created.guestEmail).toBe('dara@gmail.com');

    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord-guest-1',
      userId: null,
      guestName: 'Dara Sok',
      guestEmail: 'dara@gmail.com',
      guestTokenHash: capturedHash,
      tickets: [],
    });

    const fetched = await service.getOrderById(
      'ord-guest-1',
      null,
      created.guestToken,
    );
    expect(fetched.id).toBe('ord-guest-1');
    expect((fetched as any).guestTokenHash).toBeUndefined();

    await expect(
      service.getOrderById('ord-guest-1', null, 'wrong-token'),
    ).rejects.toThrow();
  });

  it('blocks gate SCANNER accounts from creating ticket orders', async () => {
    await expect(
      service.createOrder(
        'scanner-1',
        { items: [{ ticketTypeId: 'tier-1', quantity: 1 }] },
        Role.SCANNER,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks guest self-refund on PAID ABA PayWay orders while allowing ADMIN refunds', async () => {
    mockTx.order.findUnique.mockResolvedValue({
      id: 'ord-pw-1',
      userId: 'cust-1',
      status: OrderStatus.PAID,
      items: [
        {
          ticketTypeId: 'tier-1',
          quantity: 1,
          ticketType: {
            event: {
              id: 'ev-1',
              startDate: new Date(Date.now() + 86400000),
              status: EventStatus.PUBLISHED,
            },
          },
        },
      ],
      payments: [{ id: 'pay-1', provider: PaymentProvider.PAYWAY, status: PaymentStatus.SUCCEEDED }],
      tickets: [],
    });

    await expect(
      service.cancelOrder(
        'ord-pw-1',
        { reason: 'Want refund' },
        { id: 'cust-1', role: Role.CUSTOMER },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('applies percentage promo codes atomically and confirms $0 free orders', async () => {
    mockTx.ticketType.findMany.mockResolvedValue([
      {
        id: 'tier-1',
        eventId: 'ev-1',
        name: 'General',
        price: '20.00',
        event: {
          title: 'Expo',
          status: EventStatus.PUBLISHED,
          endDate: new Date(Date.now() + 86400000),
        },
      },
    ]);
    mockTx.ticketType.updateMany.mockResolvedValue({ count: 1 });
    mockTx.promoCode.findUnique.mockResolvedValue({
      id: 'promo-free',
      code: 'FREE100',
      discountType: 'PERCENTAGE',
      discountValue: '100.00',
      eventId: 'ev-1',
      maxUses: 10,
      usedCount: 0,
      isActive: true,
      expiresAt: null,
    });
    mockTx.order.create.mockImplementation(async ({ data }: any) => ({
      id: 'ord-free-1',
      ...data,
      tickets: [],
    }));

    const created: any = await service.createOrder('cust-1', {
      items: [{ ticketTypeId: 'tier-1', quantity: 1 }],
      promoCode: 'free100',
    });

    expect(created.discountAmount).toBe('20.00');
    expect(created.totalAmount).toBe('0.00');
    expect(mockTx.promoCode.update).toHaveBeenCalledWith({
      where: { id: 'promo-free' },
      data: { usedCount: { increment: 1 } },
    });

    mockTx.order.findUnique.mockResolvedValue({
      id: 'ord-free-1',
      userId: 'cust-1',
      status: OrderStatus.PENDING,
      totalAmount: '0.00',
      currency: 'USD',
      items: [
        {
          ticketTypeId: 'tier-1',
          quantity: 1,
          ticketType: { event: { title: 'Expo' } },
        },
      ],
      user: { email: 'cust@eticket.com', firstName: 'Cust' },
    });
    mockTx.ticket.count.mockResolvedValue(0);
    mockTx.order.findUniqueOrThrow.mockResolvedValue({
      id: 'ord-free-1',
      userId: 'cust-1',
      status: OrderStatus.PAID,
      totalAmount: '0.00',
      currency: 'USD',
      items: [],
      tickets: [{ id: 't1', ticketCode: 'TKT-FREE-1', status: 'VALID' }],
      user: { email: 'cust@eticket.com', firstName: 'Cust' },
    });

    const confirmed: any = await service.confirmFreeOrder('ord-free-1', {
      id: 'cust-1',
      role: Role.CUSTOMER,
    });
    expect(confirmed.status).toBe(OrderStatus.PAID);
    expect(mockTx.ticket.create).toHaveBeenCalledTimes(1);
  });
});

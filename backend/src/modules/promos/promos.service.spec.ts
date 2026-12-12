import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DiscountType, Role } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { PromosService, computeDiscountCents } from './promos.service';

describe('PromosService', () => {
  let service: PromosService;

  const mockPrisma: any = {
    event: { findUnique: jest.fn() },
    promoCode: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    ticketType: { findMany: jest.fn() },
  };

  const mockAudit: any = {
    record: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PromosService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<PromosService>(PromosService);
    jest.clearAllMocks();
  });

  it('computes percentage and fixed discounts clamped to subtotal', () => {
    expect(computeDiscountCents(5000, DiscountType.PERCENTAGE, '20')).toBe(1000);
    expect(computeDiscountCents(5000, DiscountType.FIXED, '15.00')).toBe(1500);
    expect(computeDiscountCents(1000, DiscountType.FIXED, '50.00')).toBe(1000);
  });

  it('rejects percentage promo values exceeding 100%', async () => {
    await expect(
      service.createPromo(
        {
          code: 'BAD150',
          discountType: DiscountType.PERCENTAGE,
          discountValue: 150,
          eventId: 'ev-1',
        },
        { id: 'org-1', role: Role.ORGANIZER },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('forbids an organizer from creating a promo code for another organizer event', async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: 'ev-other',
      organizerId: 'org-other',
    });

    await expect(
      service.createPromo(
        {
          code: 'STEAL20',
          discountType: DiscountType.PERCENTAGE,
          discountValue: 20,
          eventId: 'ev-other',
        },
        { id: 'org-1', role: Role.ORGANIZER },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('validates promo code preview totals accurately', async () => {
    mockPrisma.promoCode.findUnique.mockResolvedValue({
      id: 'promo-1',
      code: 'EARLY25',
      discountType: DiscountType.PERCENTAGE,
      discountValue: '25.00',
      eventId: 'ev-1',
      maxUses: 50,
      usedCount: 5,
      isActive: true,
      expiresAt: null,
    });
    mockPrisma.ticketType.findMany.mockResolvedValue([
      { id: 'tier-1', eventId: 'ev-1', price: '40.00' },
    ]);

    const result = await service.validatePromoPreview({
      code: 'early25',
      items: [{ ticketTypeId: 'tier-1', quantity: 2 }],
    });

    expect(result.valid).toBe(true);
    expect(result.code).toBe('EARLY25');
    expect(result.subtotalAmount).toBe('80.00');
    expect(result.discountAmount).toBe('20.00');
    expect(result.totalAmount).toBe('60.00');
  });
});

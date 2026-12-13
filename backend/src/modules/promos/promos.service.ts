import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DiscountType, Prisma, Role } from '@prisma/client';
import { fromMinorUnits, toMinorUnits } from '../../common/utils/money.util';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedActor } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePromoDto, UpdatePromoDto, ValidatePromoDto } from './dto/promo.dto';

export function computeDiscountCents(
  subtotalCents: number,
  discountType: DiscountType,
  discountValue: Prisma.Decimal | string | number,
): number {
  if (subtotalCents <= 0) return 0;
  if (discountType === DiscountType.PERCENTAGE) {
    const pct = Number(discountValue);
    return Math.min(subtotalCents, Math.max(0, Math.round((subtotalCents * pct) / 100)));
  }
  const fixedCents = toMinorUnits(String(discountValue));
  return Math.min(subtotalCents, Math.max(0, fixedCents));
}

@Injectable()
export class PromosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async createPromo(dto: CreatePromoDto, currentUser: AuthenticatedActor) {
    if (
      dto.discountType === DiscountType.PERCENTAGE &&
      dto.discountValue > 100
    ) {
      throw new BadRequestException('Percentage discount cannot exceed 100%');
    }

    if (dto.eventId) {
      const event = await this.prisma.event.findUnique({
        where: { id: dto.eventId },
        select: { id: true, organizerId: true },
      });
      if (!event) {
        throw new NotFoundException(`Event with ID "${dto.eventId}" not found`);
      }
      if (
        currentUser.role !== Role.ADMIN &&
        event.organizerId !== currentUser.id
      ) {
        throw new ForbiddenException(
          'You can only create promo codes for your own events',
        );
      }
    } else if (currentUser.role !== Role.ADMIN) {
      throw new BadRequestException(
        'Organizers must select one of their events for a promo code',
      );
    }

    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.promoCode.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Promo code "${code}" already exists`);
    }

    const promo = await this.prisma.promoCode.create({
      data: {
        code,
        discountType: dto.discountType ?? DiscountType.PERCENTAGE,
        discountValue: dto.discountValue.toFixed(2),
        eventId: dto.eventId || null,
        maxUses: dto.maxUses ?? null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        createdById: currentUser.id,
      },
      include: {
        event: { select: { id: true, title: true } },
      },
    });

    await this.auditService.record({
      actorId: currentUser.id,
      action: 'PROMO_CREATED',
      entityType: 'PromoCode',
      entityId: promo.id,
      metadata: {
        code: promo.code,
        discountType: promo.discountType,
        discountValue: promo.discountValue.toString(),
        eventId: promo.eventId,
      },
    });

    return promo;
  }

  async listPromos(currentUser: AuthenticatedActor) {
    const where: Prisma.PromoCodeWhereInput =
      currentUser.role === Role.ADMIN
        ? {}
        : {
            OR: [
              { createdById: currentUser.id },
              { event: { organizerId: currentUser.id } },
            ],
          };

    return this.prisma.promoCode.findMany({
      where,
      include: {
        event: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updatePromo(
    id: string,
    dto: UpdatePromoDto,
    currentUser: AuthenticatedActor,
  ) {
    const existing = await this.prisma.promoCode.findUnique({
      where: { id },
      include: { event: { select: { organizerId: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Promo code with ID "${id}" not found`);
    }

    const isOwner =
      existing.createdById === currentUser.id ||
      existing.event?.organizerId === currentUser.id;
    if (currentUser.role !== Role.ADMIN && !isOwner) {
      throw new ForbiddenException('You do not have access to this promo code');
    }

    const updated = await this.prisma.promoCode.update({
      where: { id },
      data: {
        isActive: dto.isActive,
        maxUses: dto.maxUses,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      },
      include: {
        event: { select: { id: true, title: true } },
      },
    });

    await this.auditService.record({
      actorId: currentUser.id,
      action: 'PROMO_UPDATED',
      entityType: 'PromoCode',
      entityId: id,
      metadata: { isActive: updated.isActive, maxUses: updated.maxUses },
    });

    return updated;
  }

  async validatePromoPreview(dto: ValidatePromoDto) {
    const code = dto.code.trim().toUpperCase();
    const promo = await this.prisma.promoCode.findUnique({
      where: { code },
    });

    if (!promo || !promo.isActive) {
      throw new NotFoundException(`Promo code "${code}" is invalid or inactive`);
    }

    if (promo.expiresAt && promo.expiresAt <= new Date()) {
      throw new BadRequestException(`Promo code "${code}" has expired`);
    }

    if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
      throw new ConflictException(
        `Promo code "${code}" has reached its redemption limit`,
      );
    }

    const tierIds = Array.from(new Set(dto.items.map((i) => i.ticketTypeId)));
    const tiers = await this.prisma.ticketType.findMany({
      where: { id: { in: tierIds } },
      select: { id: true, eventId: true, price: true },
    });
    const tierMap = new Map(tiers.map((t) => [t.id, t]));

    let subtotalCents = 0;
    for (const item of dto.items) {
      const tier = tierMap.get(item.ticketTypeId);
      if (!tier) {
        throw new NotFoundException(
          `Ticket type "${item.ticketTypeId}" not found`,
        );
      }
      if (promo.eventId && tier.eventId !== promo.eventId) {
        throw new BadRequestException(
          `Promo code "${code}" does not apply to this event`,
        );
      }
      subtotalCents += toMinorUnits(tier.price) * item.quantity;
    }

    const discountCents = computeDiscountCents(
      subtotalCents,
      promo.discountType,
      promo.discountValue,
    );
    const totalCents = Math.max(0, subtotalCents - discountCents);

    return {
      valid: true,
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue.toString(),
      subtotalAmount: fromMinorUnits(subtotalCents),
      discountAmount: fromMinorUnits(discountCents),
      totalAmount: fromMinorUnits(totalCents),
    };
  }
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EventStatus,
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
import { AuditService } from '../audit/audit.service';
import { AuthenticatedActor } from '../events/events.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { computeDiscountCents } from '../promos/promos.service';
import { TicketsService } from '../tickets/tickets.service';
import { WaitlistService } from '../waitlist/waitlist.service';
import { CancelOrderDto, CreateOrderDto } from './dto/create-order.dto';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
};

@Injectable()
export class OrdersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrdersService.name);
  private readonly reservationMinutes: number;
  private readonly qrSigningSecret: string;
  private expiryInterval: ReturnType<typeof setInterval> | null = null;
  private isSweeping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly ticketsService: TicketsService,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly waitlistService?: WaitlistService,
  ) {
    this.reservationMinutes =
      this.configService.get<number>('orders.reservationMinutes') || 15;
    this.qrSigningSecret =
      this.configService.get<string>('jwt.qrSigningSecret') ||
      this.configService.get<string>('jwt.secret') ||
      'eticket-qr-signing-secret-change-in-production-2026';
  }

  onModuleInit() {
    const nodeEnv =
      this.configService.get<string>('nodeEnv') || process.env.NODE_ENV;
    if (nodeEnv === 'test') {
      return;
    }

    this.expiryInterval = setInterval(() => {
      if (this.isSweeping) return;
      this.isSweeping = true;
      void this.expireStaleOrders()
        .catch((err) => {
          this.logger.warn(
            `Scheduled stale-order sweep failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          );
        })
        .finally(() => {
          this.isSweeping = false;
        });
    }, 60_000);
    this.expiryInterval.unref?.();
  }

  onModuleDestroy() {
    if (this.expiryInterval) {
      clearInterval(this.expiryInterval);
      this.expiryInterval = null;
    }
  }

  async createOrder(
    userId: string | null,
    dto: CreateOrderDto,
    actorRole?: Role,
  ) {
    let resolvedRole = actorRole;
    if (userId && !resolvedRole && typeof this.prisma.user?.findUnique === 'function') {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true, isActive: true },
      });
      if (user) {
        if (user.isActive === false) {
          throw new ForbiddenException('This account has been suspended.');
        }
        resolvedRole = user.role;
      }
    }

    if (resolvedRole === Role.SCANNER) {
      throw new ForbiddenException(
        'Gate scanner accounts cannot place customer ticket orders. Please sign in with a buyer account.',
      );
    }

    await this.expireStaleOrders();

    let guestToken: string | undefined;
    let guestTokenHash: string | null = null;
    let guestName: string | null = null;
    let guestEmail: string | null = null;
    let guestPhone: string | null = null;

    if (!userId) {
      guestName = dto.guestName?.trim() || null;
      guestEmail = dto.guestEmail?.trim().toLowerCase() || null;
      guestPhone = dto.guestPhone?.trim() || null;

      if (!guestName || guestName.length < 2 || !guestEmail) {
        throw new BadRequestException(
          'Full name and valid email address are required for guest ticket checkout',
        );
      }

      guestToken = crypto.randomBytes(32).toString('hex');
      guestTokenHash = hashCredential(guestToken);
    }

    // Coalesce duplicate ticketTypeIds deterministically to avoid deadlocks
    const qtyByTier = new Map<string, number>();
    for (const item of dto.items) {
      const nextQty = (qtyByTier.get(item.ticketTypeId) ?? 0) + item.quantity;
      if (nextQty > 20) {
        throw new BadRequestException(
          'Maximum 20 tickets per tier allowed in a single order',
        );
      }
      qtyByTier.set(item.ticketTypeId, nextQty);
    }

    const sortedItems = Array.from(qtyByTier.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }));

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const order = await this.prisma.$transaction(
          async (tx) => {
            const now = new Date();
            const tierIds = sortedItems.map((i) => i.ticketTypeId);
            const tiers = await tx.ticketType.findMany({
              where: { id: { in: tierIds } },
              include: { event: true },
            });

            const tierMap = new Map(tiers.map((t) => [t.id, t]));
            let totalCents = 0;
            const orderItemsData: Array<{
              ticketTypeId: string;
              quantity: number;
              unitPrice: string;
              subtotal: string;
            }> = [];

            for (const item of sortedItems) {
              const tier = tierMap.get(item.ticketTypeId);
              if (!tier) {
                throw new NotFoundException(
                  `Ticket type with ID "${item.ticketTypeId}" not found`,
                );
              }
              if (tier.event.status !== EventStatus.PUBLISHED) {
                throw new BadRequestException(
                  `Event "${tier.event.title}" is not currently open for ticket sales`,
                );
              }
              if (tier.event.endDate <= now) {
                throw new BadRequestException(
                  `Event "${tier.event.title}" has already ended`,
                );
              }

              // Conditional atomic inventory reservation
              const updated = await tx.ticketType.updateMany({
                where: {
                  id: item.ticketTypeId,
                  remainingQuantity: { gte: item.quantity },
                },
                data: {
                  remainingQuantity: { decrement: item.quantity },
                },
              });

              if (updated.count !== 1) {
                throw new ConflictException(
                  `Insufficient ticket inventory for "${tier.name}"`,
                );
              }

              const unitCents = toMinorUnits(tier.price);
              const subtotalCents = unitCents * item.quantity;
              totalCents += subtotalCents;

              orderItemsData.push({
                ticketTypeId: tier.id,
                quantity: item.quantity,
                unitPrice: fromMinorUnits(unitCents),
                subtotal: fromMinorUnits(subtotalCents),
              });
            }

            let promoCodeId: string | null = null;
            let discountCents = 0;
            const requestedPromoCode = dto.promoCode?.trim().toUpperCase();

            if (requestedPromoCode) {
              const promo = await tx.promoCode.findUnique({
                where: { code: requestedPromoCode },
              });
              if (!promo || !promo.isActive) {
                throw new BadRequestException(
                  `Promo code "${requestedPromoCode}" is invalid or inactive`,
                );
              }
              if (promo.expiresAt && promo.expiresAt <= now) {
                throw new BadRequestException(
                  `Promo code "${requestedPromoCode}" has expired`,
                );
              }
              if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
                throw new ConflictException(
                  `Promo code "${requestedPromoCode}" has reached its redemption limit`,
                );
              }
              if (promo.eventId) {
                const allMatchEvent = tiers.every(
                  (t) => t.eventId === promo.eventId,
                );
                if (!allMatchEvent) {
                  throw new BadRequestException(
                    `Promo code "${requestedPromoCode}" does not apply to all selected events`,
                  );
                }
              }

              discountCents = computeDiscountCents(
                totalCents,
                promo.discountType,
                promo.discountValue,
              );
              promoCodeId = promo.id;

              await tx.promoCode.update({
                where: { id: promo.id },
                data: { usedCount: { increment: 1 } },
              });
            }

            const finalTotalCents = Math.max(0, totalCents - discountCents);
            const expiresAt = new Date(
              now.getTime() + this.reservationMinutes * 60 * 1000,
            );

            return tx.order.create({
              data: {
                userId: userId ?? null,
                guestName,
                guestEmail,
                guestPhone,
                guestTokenHash,
                promoCodeId,
                discountAmount: fromMinorUnits(discountCents),
                totalAmount: fromMinorUnits(finalTotalCents),
                currency: 'USD',
                status: OrderStatus.PENDING,
                expiresAt,
                items: {
                  create: orderItemsData,
                },
              },
              include: this.orderInclude(),
            });
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          },
        );

        return {
          ...this.formatOrder(order),
          ...(guestToken ? { guestToken } : {}),
        };
      } catch (err: any) {
        if (err?.code === 'P2034' && attempt < maxAttempts) {
          continue;
        }
        throw err;
      }
    }
  }

  async getMyOrders(userId: string) {
    await this.expireStaleOrders(userId);

    const orders = await this.prisma.order.findMany({
      where: { userId },
      include: this.orderInclude(),
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((order) => this.formatOrder(order));
  }

  async getOrderById(
    orderId: string,
    currentUser?: AuthenticatedActor | null,
    guestToken?: string | null,
  ) {
    await this.expireOrderIfStale(orderId);

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: this.orderInclude(),
    });

    if (!order) {
      throw new NotFoundException(`Order with ID "${orderId}" not found`);
    }

    this.assertOrderAccess(order, currentUser, guestToken);

    return this.formatOrder(order);
  }

  async cancelOrder(
    orderId: string,
    dto: CancelOrderDto,
    currentUser?: AuthenticatedActor | null,
    guestToken?: string | null,
  ) {
    await this.expireOrderIfStale(orderId);

    const updatedOrder = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: {
            include: {
              ticketType: {
                include: {
                  event: {
                    select: { id: true, startDate: true, status: true },
                  },
                },
              },
            },
          },
          payments: {
            select: { id: true, provider: true, status: true },
          },
          tickets: true,
        },
      });

      if (!order) {
        throw new NotFoundException(`Order with ID "${orderId}" not found`);
      }

      this.assertOrderAccess(order, currentUser, guestToken);

      const now = new Date();
      const isAdmin = currentUser?.role === Role.ADMIN;
      const reason =
        dto.reason?.trim() || (currentUser ? 'Cancelled by user' : 'Cancelled by guest');

      if (order.status === OrderStatus.PENDING) {
        const claimed = await tx.order.updateMany({
          where: {
            id: order.id,
            status: OrderStatus.PENDING,
            inventoryReleased: false,
          },
          data: {
            status: OrderStatus.CANCELLED,
            cancelledAt: now,
            cancellationReason: reason,
            inventoryReleased: true,
          },
        });

        if (claimed.count !== 1) {
          throw new ConflictException('Order status changed concurrently');
        }

        for (const item of order.items) {
          await tx.ticketType.update({
            where: { id: item.ticketTypeId },
            data: { remainingQuantity: { increment: item.quantity } },
          });
        }

        if (order.promoCodeId && tx.promoCode?.updateMany) {
          await tx.promoCode.updateMany({
            where: { id: order.promoCodeId, usedCount: { gt: 0 } },
            data: { usedCount: { decrement: 1 } },
          });
        }
      } else if (order.status === OrderStatus.PAID) {
        const anyUsed = order.tickets.some(
          (t) => t.status === TicketStatus.USED,
        );
        if (anyUsed) {
          throw new BadRequestException(
            'Cannot refund an order after a ticket has already been checked in',
          );
        }

        if (!isAdmin) {
          const eventAlreadyStarted = order.items.some(
            (item) =>
              item.ticketType?.event?.startDate &&
              new Date(item.ticketType.event.startDate) <= now,
          );
          if (eventAlreadyStarted) {
            throw new BadRequestException(
              'Self-service refunds are closed once the event has started. Contact support for assistance.',
            );
          }

          const settledWithPayWay = order.payments?.some(
            (p) =>
              p.status === PaymentStatus.SUCCEEDED &&
              p.provider === PaymentProvider.PAYWAY,
          );
          if (settledWithPayWay) {
            throw new BadRequestException(
              'ABA PayWay transactions must be refunded by an administrator so card/KHQR funds can be reconciled.',
            );
          }
        }

        const claimed = await tx.order.updateMany({
          where: {
            id: order.id,
            status: OrderStatus.PAID,
            inventoryReleased: false,
          },
          data: {
            status: OrderStatus.REFUNDED,
            cancelledAt: now,
            cancellationReason: reason,
            inventoryReleased: true,
          },
        });

        if (claimed.count !== 1) {
          throw new ConflictException('Order status changed concurrently');
        }

        await tx.ticket.updateMany({
          where: { orderId: order.id, status: TicketStatus.VALID },
          data: { status: TicketStatus.CANCELLED },
        });

        await tx.payment.updateMany({
          where: { orderId: order.id, status: PaymentStatus.SUCCEEDED },
          data: { status: PaymentStatus.REFUNDED },
        });

        for (const item of order.items) {
          await tx.ticketType.update({
            where: { id: item.ticketTypeId },
            data: { remainingQuantity: { increment: item.quantity } },
          });
        }
      } else {
        throw new BadRequestException(
          `Orders with status "${order.status}" cannot be cancelled`,
        );
      }

      return tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: this.orderInclude(),
      });
    });

    const formatted = this.formatOrder(updatedOrder);
    const releasedTierIds = (updatedOrder.items ?? []).map(
      (i: { ticketTypeId: string }) => i.ticketTypeId,
    );
    void this.waitlistService?.notifyReleasedTierSeats(releasedTierIds);

    if (updatedOrder.status === OrderStatus.REFUNDED) {
      const recipientEmail =
        updatedOrder.user?.email || updatedOrder.guestEmail;
      if (recipientEmail) {
        void this.notificationsService?.sendOrderRefundedEmail({
          orderId: updatedOrder.id,
          recipientEmail,
          buyerName: updatedOrder.guestName || updatedOrder.user?.firstName,
          totalAmount: String(updatedOrder.totalAmount),
          currency: updatedOrder.currency,
          reason: updatedOrder.cancellationReason,
        });
      }
      if (currentUser?.role === Role.ADMIN) {
        await this.auditService?.record({
          actorId: currentUser.id,
          action: 'ORDER_REFUNDED',
          entityType: 'Order',
          entityId: updatedOrder.id,
          metadata: {
            amount: String(updatedOrder.totalAmount),
            reason: updatedOrder.cancellationReason,
          },
        });
      }
    }

    return formatted;
  }

  async confirmFreeOrder(
    orderId: string,
    currentUser?: AuthenticatedActor | null,
    guestToken?: string | null,
  ) {
    await this.expireOrderIfStale(orderId);

    const updatedOrder = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: { include: { ticketType: { include: { event: true } } } },
          user: { select: SAFE_USER_SELECT },
        },
      });

      if (!order) {
        throw new NotFoundException(`Order with ID "${orderId}" not found`);
      }

      this.assertOrderAccess(order, currentUser, guestToken);

      if (order.status === OrderStatus.PAID) {
        return tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: this.orderInclude(),
        });
      }

      if (order.status !== OrderStatus.PENDING) {
        throw new BadRequestException(
          `Order cannot be confirmed in status "${order.status}"`,
        );
      }

      if (toMinorUnits(order.totalAmount) > 0) {
        throw new BadRequestException(
          'Orders with a positive balance must complete payment via ABA PayWay',
        );
      }

      const now = new Date();
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.PAID,
          paidAt: now,
          paymentReference: `FREE-${orderId.slice(0, 8).toUpperCase()}`,
        },
      });

      const existingCount = await tx.ticket.count({ where: { orderId } });
      if (existingCount === 0) {
        for (const item of order.items) {
          for (let i = 0; i < item.quantity; i++) {
            const ticketId = crypto.randomUUID();
            const ticketCode = generateTicketCode();
            const qrPayload = signTicketCredential(
              ticketId,
              ticketCode,
              this.qrSigningSecret,
            );
            await tx.ticket.create({
              data: {
                id: ticketId,
                orderId,
                ticketTypeId: item.ticketTypeId,
                ticketCode,
                qrTokenHash: hashCredential(qrPayload),
                status: TicketStatus.VALID,
              },
            });
          }
        }
      }

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: this.orderInclude(),
      });
    });

    const formatted = this.formatOrder(updatedOrder);
    const recipientEmail =
      updatedOrder.user?.email || updatedOrder.guestEmail;
    if (recipientEmail && Array.isArray(formatted.tickets)) {
      void this.notificationsService?.sendOrderPaidEmail({
        orderId: formatted.id,
        recipientEmail,
        buyerName: updatedOrder.guestName || updatedOrder.user?.firstName,
        totalAmount: String(formatted.totalAmount),
        currency: formatted.currency,
        ticketCodes: formatted.tickets.map((t: any) => t.ticketCode),
        eventTitle:
          updatedOrder.items?.[0]?.ticketType?.event?.title || 'Event Tickets',
        guestToken,
      });
    }

    return formatted;
  }

  public assertOrderAccess(
    order: { userId: string | null; guestTokenHash?: string | null },
    currentUser?: AuthenticatedActor | null,
    rawGuestToken?: string | null,
  ) {
    if (currentUser?.role === Role.ADMIN) {
      return;
    }

    if (currentUser && order.userId && order.userId === currentUser.id) {
      return;
    }

    if (rawGuestToken && order.guestTokenHash) {
      const providedHash = hashCredential(rawGuestToken.trim());
      const providedBuf = Buffer.from(providedHash, 'hex');
      const expectedBuf = Buffer.from(order.guestTokenHash, 'hex');
      if (
        providedBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(providedBuf, expectedBuf)
      ) {
        return;
      }
    }

    if (!currentUser) {
      throw new UnauthorizedException(
        'Please provide a valid guest order token or sign in to access this order',
      );
    }

    throw new ForbiddenException('You do not have access to this order');
  }

  /**
   * Releases reserved inventory for a single stale PENDING order atomically.
   */
  async expireOrderIfStale(orderId: string): Promise<void> {
    const now = new Date();
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        status: OrderStatus.PENDING,
        inventoryReleased: false,
        expiresAt: { lte: now },
      },
      include: { items: true },
    });

    if (order) {
      await this.releaseSingleExpiredOrder(
        order.id,
        order.items,
        order.promoCodeId,
      );
    }
  }

  /**
   * Sweeps stale PENDING orders whose reservation window has elapsed and releases inventory once.
   */
  async expireStaleOrders(userId?: string): Promise<number> {
    const batchSize = 50;
    const maxBatches = 10;
    let releasedCount = 0;

    for (let batch = 0; batch < maxBatches; batch++) {
      const now = new Date();
      const staleOrders = await this.prisma.order.findMany({
        where: {
          ...(userId ? { userId } : {}),
          status: OrderStatus.PENDING,
          inventoryReleased: false,
          expiresAt: { lte: now },
        },
        include: { items: true },
        take: batchSize,
      });

      if (staleOrders.length === 0) {
        break;
      }

      for (const order of staleOrders) {
        const released = await this.releaseSingleExpiredOrder(
          order.id,
          order.items,
          order.promoCodeId,
        );
        if (released) {
          releasedCount += 1;
        }
      }

      if (staleOrders.length < batchSize) {
        break;
      }
    }

    return releasedCount;
  }

  private async releaseSingleExpiredOrder(
    orderId: string,
    items: Array<{ ticketTypeId: string; quantity: number }>,
    promoCodeId?: string | null,
  ): Promise<boolean> {
    const released = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.order.updateMany({
        where: {
          id: orderId,
          status: OrderStatus.PENDING,
          inventoryReleased: false,
          expiresAt: { lte: now },
        },
        data: {
          status: OrderStatus.EXPIRED,
          inventoryReleased: true,
        },
      });

      if (claimed.count !== 1) {
        return false;
      }

      for (const item of items) {
        await tx.ticketType.update({
          where: { id: item.ticketTypeId },
          data: { remainingQuantity: { increment: item.quantity } },
        });
      }

      if (promoCodeId && tx.promoCode?.updateMany) {
        await tx.promoCode.updateMany({
          where: { id: promoCodeId, usedCount: { gt: 0 } },
          data: { usedCount: { decrement: 1 } },
        });
      }

      return true;
    });

    if (released && items.length > 0) {
      void this.waitlistService?.notifyReleasedTierSeats(
        items.map((i) => i.ticketTypeId),
      );
    }

    return released;
  }

  private orderInclude() {
    return {
      user: { select: SAFE_USER_SELECT },
      items: {
        include: {
          ticketType: {
            include: {
              event: true,
            },
          },
        },
      },
      payments: {
        orderBy: { createdAt: 'desc' as const },
      },
      tickets: {
        include: {
          ticketType: {
            include: {
              event: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' as const },
      },
    };
  }

  public formatOrder(order: any) {
    const { guestTokenHash: _hiddenGuestTokenHash, ...safeOrder } = order;
    return {
      ...safeOrder,
      tickets: Array.isArray(safeOrder.tickets)
        ? safeOrder.tickets.map((t: any) => {
            const { qrTokenHash: _hidden, ...rest } = t;
            return {
              ...rest,
              qrPayload: this.ticketsService.buildQrPayload(t),
            };
          })
        : [],
    };
  }
}

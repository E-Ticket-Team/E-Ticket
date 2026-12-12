import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import {
  EventStatus,
  OrderStatus,
  Prisma,
  Role,
  TicketStatus,
} from '@prisma/client';
import { fromMinorUnits, toMinorUnits } from '../../common/utils/money.util';
import { buildCsvString } from '../../common/utils/csv.util';
import { AuthenticatedActor } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AssignScannerDto,
  AssignTeamMemberDto,
} from './dto/assign-scanner.dto';

const SAFE_ATTENDEE_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phoneNumber: true,
};

@Injectable()
export class OrganizerService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(currentUser: AuthenticatedActor) {
    const eventFilter: Prisma.EventWhereInput =
      currentUser.role === Role.ADMIN
        ? {}
        : { organizerId: currentUser.id };

    const events = await this.prisma.event.findMany({
      where: eventFilter,
      include: {
        ticketTypes: {
          include: {
            tickets: {
              select: { id: true, status: true, createdAt: true },
            },
            orderItems: {
              include: {
                order: {
                  select: {
                    id: true,
                    status: true,
                    paidAt: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { startDate: 'asc' },
    });

    let grossCents = 0;
    let refundedCents = 0;
    let ticketsSold = 0;
    let availableTickets = 0;
    let totalCheckIns = 0;
    const salesByDay = new Map<string, { tickets: number; revenueCents: number }>();

    const eventBreakdown = events.map((ev) => {
      let evTicketsSold = 0;
      let evCheckIns = 0;
      let evCapacity = 0;
      let evRemaining = 0;
      let evGrossCents = 0;
      let evRefundedCents = 0;

      for (const tier of ev.ticketTypes) {
        evCapacity += tier.totalQuantity;
        evRemaining += tier.remainingQuantity;
        if (ev.status === EventStatus.PUBLISHED) {
          availableTickets += tier.remainingQuantity;
        }

        for (const t of tier.tickets) {
          if (t.status !== TicketStatus.CANCELLED) {
            evTicketsSold += 1;
            ticketsSold += 1;
          }
          if (t.status === TicketStatus.USED) {
            evCheckIns += 1;
            totalCheckIns += 1;
          }
        }

        for (const item of tier.orderItems) {
          const itemCents = toMinorUnits(item.subtotal);
          if (item.order.status === OrderStatus.PAID) {
            evGrossCents += itemCents;
            grossCents += itemCents;
            const dateKey = (item.order.paidAt ?? item.order.createdAt)
              .toISOString()
              .slice(0, 10);
            const cur = salesByDay.get(dateKey) ?? { tickets: 0, revenueCents: 0 };
            cur.tickets += item.quantity;
            cur.revenueCents += itemCents;
            salesByDay.set(dateKey, cur);
          } else if (item.order.status === OrderStatus.REFUNDED) {
            evGrossCents += itemCents;
            evRefundedCents += itemCents;
            grossCents += itemCents;
            refundedCents += itemCents;
          }
        }
      }

      const evNetCents = Math.max(0, evGrossCents - evRefundedCents);

      return {
        eventId: ev.id,
        title: ev.title,
        status: ev.status,
        startDate: ev.startDate,
        venue: ev.venue,
        totalCapacity: evCapacity,
        remainingQuantity: evRemaining,
        ticketsSold: evTicketsSold,
        checkIns: evCheckIns,
        checkInRate:
          evTicketsSold > 0
            ? Math.round((evCheckIns / evTicketsSold) * 1000) / 10
            : 0,
        grossRevenue: fromMinorUnits(evGrossCents),
        refundedAmount: fromMinorUnits(evRefundedCents),
        netRevenue: fromMinorUnits(evNetCents),
      };
    });

    const netCents = Math.max(0, grossCents - refundedCents);
    const salesOverTime = Array.from(salesByDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, data]) => ({
        date,
        tickets: data.tickets,
        revenue: fromMinorUnits(data.revenueCents),
      }));

    return {
      summary: {
        totalEvents: events.length,
        publishedEvents: events.filter((e) => e.status === EventStatus.PUBLISHED).length,
        draftEvents: events.filter((e) => e.status === EventStatus.DRAFT).length,
        ticketsSold,
        availableTickets,
        grossRevenue: fromMinorUnits(grossCents),
        refundedAmount: fromMinorUnits(refundedCents),
        netRevenue: fromMinorUnits(netCents),
        totalCheckIns,
        checkInRate:
          ticketsSold > 0
            ? Math.round((totalCheckIns / ticketsSold) * 1000) / 10
            : 0,
      },
      revenuePolicy:
        'Gross revenue includes PAID and REFUNDED orders; refunded orders are deducted in Net Revenue and their cancelled tickets are excluded from Tickets Sold.',
      salesOverTime,
      eventBreakdown,
    };
  }

  async getEventAnalytics(eventId: string, currentUser: AuthenticatedActor) {
    const event = await this.assertEventAccess(eventId, currentUser);

    const full = await this.prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      include: {
        ticketTypes: {
          orderBy: { price: 'asc' },
          include: {
            tickets: true,
            orderItems: {
              include: {
                order: {
                  select: { id: true, status: true, paidAt: true, createdAt: true },
                },
              },
            },
          },
        },
      },
    });

    let totalCapacity = 0;
    let remainingQuantity = 0;
    let ticketsSold = 0;
    let checkIns = 0;
    let grossCents = 0;
    let refundedCents = 0;
    const salesByDay = new Map<string, { tickets: number; revenueCents: number }>();

    const tierDistribution = full.ticketTypes.map((tier) => {
      totalCapacity += tier.totalQuantity;
      remainingQuantity += tier.remainingQuantity;

      let tierSold = 0;
      let tierCheckedIn = 0;
      let tierCancelled = 0;
      let tierGrossCents = 0;
      let tierRefundedCents = 0;

      for (const t of tier.tickets) {
        if (t.status === TicketStatus.CANCELLED) {
          tierCancelled += 1;
        } else {
          tierSold += 1;
          ticketsSold += 1;
        }
        if (t.status === TicketStatus.USED) {
          tierCheckedIn += 1;
          checkIns += 1;
        }
      }

      for (const item of tier.orderItems) {
        const sub = toMinorUnits(item.subtotal);
        if (item.order.status === OrderStatus.PAID) {
          tierGrossCents += sub;
          grossCents += sub;
          const dateKey = (item.order.paidAt ?? item.order.createdAt)
            .toISOString()
            .slice(0, 10);
          const cur = salesByDay.get(dateKey) ?? { tickets: 0, revenueCents: 0 };
          cur.tickets += item.quantity;
          cur.revenueCents += sub;
          salesByDay.set(dateKey, cur);
        } else if (item.order.status === OrderStatus.REFUNDED) {
          tierGrossCents += sub;
          tierRefundedCents += sub;
          grossCents += sub;
          refundedCents += sub;
        }
      }

      return {
        ticketTypeId: tier.id,
        name: tier.name,
        price: tier.price,
        totalQuantity: tier.totalQuantity,
        remainingQuantity: tier.remainingQuantity,
        soldCount: tierSold,
        checkedInCount: tierCheckedIn,
        cancelledCount: tierCancelled,
        netRevenue: fromMinorUnits(Math.max(0, tierGrossCents - tierRefundedCents)),
      };
    });

    const salesOverTime = Array.from(salesByDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, data]) => ({
        date,
        tickets: data.tickets,
        revenue: fromMinorUnits(data.revenueCents),
      }));

    return {
      event: {
        id: full.id,
        title: full.title,
        status: full.status,
        startDate: full.startDate,
        endDate: full.endDate,
        venue: full.venue,
      },
      summary: {
        totalCapacity,
        remainingQuantity,
        ticketsSold,
        checkIns,
        checkInRate:
          ticketsSold > 0
            ? Math.round((checkIns / ticketsSold) * 1000) / 10
            : 0,
        grossRevenue: fromMinorUnits(grossCents),
        refundedAmount: fromMinorUnits(refundedCents),
        netRevenue: fromMinorUnits(Math.max(0, grossCents - refundedCents)),
      },
      tierDistribution,
      salesOverTime,
    };
  }

  async getEventAttendees(
    eventId: string,
    currentUser: AuthenticatedActor,
    filters: { search?: string; ticketTypeId?: string; status?: TicketStatus },
  ) {
    await this.assertEventAccess(eventId, currentUser);

    const where: Prisma.TicketWhereInput = {
      ticketType: { eventId },
    };

    if (filters.ticketTypeId) {
      where.ticketTypeId = filters.ticketTypeId;
    }
    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { ticketCode: { contains: q, mode: 'insensitive' } },
        {
          order: {
            OR: [
              { guestEmail: { contains: q, mode: 'insensitive' } },
              { guestName: { contains: q, mode: 'insensitive' } },
              {
                user: {
                  OR: [
                    { email: { contains: q, mode: 'insensitive' } },
                    { firstName: { contains: q, mode: 'insensitive' } },
                    { lastName: { contains: q, mode: 'insensitive' } },
                  ],
                },
              },
            ],
          },
        },
      ];
    }

    const tickets = await this.prisma.ticket.findMany({
      where,
      include: {
        ticketType: {
          select: { id: true, name: true, price: true },
        },
        order: {
          select: {
            id: true,
            status: true,
            paymentReference: true,
            guestName: true,
            guestEmail: true,
            guestPhone: true,
            createdAt: true,
            paidAt: true,
            user: { select: SAFE_ATTENDEE_SELECT },
          },
        },
        checkedInBy: { select: SAFE_ATTENDEE_SELECT },
      },
      orderBy: { createdAt: 'desc' },
    });

    return tickets.map(({ qrTokenHash: _hidden, ...rest }) => rest);
  }

  async getEventCheckIns(eventId: string, currentUser: AuthenticatedActor) {
    await this.assertEventAccess(eventId, currentUser);

    const checkIns = await this.prisma.ticket.findMany({
      where: {
        ticketType: { eventId },
        status: TicketStatus.USED,
      },
      include: {
        ticketType: { select: { id: true, name: true } },
        order: {
          select: {
            id: true,
            guestName: true,
            guestEmail: true,
            guestPhone: true,
            user: { select: SAFE_ATTENDEE_SELECT },
          },
        },
        checkedInBy: { select: SAFE_ATTENDEE_SELECT },
      },
      orderBy: { usedAt: 'desc' },
    });

    return checkIns.map(({ qrTokenHash: _hidden, ...rest }) => rest);
  }

  async getOrganizerOrders(
    currentUser: AuthenticatedActor,
    query: {
      page?: number;
      limit?: number;
      status?: OrderStatus;
      search?: string;
    } = {},
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(Math.max(1, query.limit ?? 100), 200);
    const skip = (page - 1) * limit;

    const eventFilter: Prisma.EventWhereInput =
      currentUser.role === Role.ADMIN ? {} : { organizerId: currentUser.id };

    const where: Prisma.OrderWhereInput = {
      items: {
        some: {
          ticketType: {
            event: eventFilter,
          },
        },
      },
    };

    if (query.status) {
      where.status = query.status;
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { paymentReference: { contains: q, mode: 'insensitive' } },
        { guestEmail: { contains: q, mode: 'insensitive' } },
        { guestName: { contains: q, mode: 'insensitive' } },
        {
          user: {
            OR: [
              { email: { contains: q, mode: 'insensitive' } },
              { firstName: { contains: q, mode: 'insensitive' } },
              { lastName: { contains: q, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    const orders = await this.prisma.order.findMany({
      where,
      include: {
        user: { select: SAFE_ATTENDEE_SELECT },
        items: {
          where: {
            ticketType: {
              event: eventFilter,
            },
          },
          include: {
            ticketType: {
              include: {
                event: {
                  select: { id: true, title: true },
                },
              },
            },
          },
        },
        payments: {
          select: {
            id: true,
            provider: true,
            amount: true,
            currency: true,
            status: true,
            idempotencyKey: true,
            providerReference: true,
            tranId: true,
            apv: true,
            gatewayStatusCode: true,
            gatewayStatusText: true,
            failureReason: true,
            paidAt: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        _count: {
          select: { tickets: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    });

    return orders.map(({ guestTokenHash: _hiddenGuestToken, ...rest }) => rest);
  }

  async getEventScanners(eventId: string, currentUser: AuthenticatedActor) {
    await this.assertEventAccess(eventId, currentUser);

    return this.prisma.eventScanner.findMany({
      where: { eventId },
      include: {
        user: { select: SAFE_ATTENDEE_SELECT },
      },
      orderBy: { assignedAt: 'desc' },
    });
  }

  async assignScanner(
    eventId: string,
    dto: AssignScannerDto,
    currentUser: AuthenticatedActor,
  ) {
    await this.assertEventAccess(eventId, currentUser);

    const scannerUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!scannerUser) {
      throw new NotFoundException(`No user found with email "${dto.email}"`);
    }

    if (scannerUser.role !== Role.SCANNER) {
      throw new BadRequestException(
        `User "${dto.email}" has role ${scannerUser.role}; only SCANNER accounts can be assigned to event gates`,
      );
    }

    if (!scannerUser.isActive) {
      throw new BadRequestException('Scanner account is currently suspended');
    }

    const existing = await this.prisma.eventScanner.findUnique({
      where: {
        eventId_userId: { eventId, userId: scannerUser.id },
      },
    });

    if (existing) {
      throw new ConflictException(
        `Scanner "${dto.email}" is already assigned to this event`,
      );
    }

    return this.prisma.eventScanner.create({
      data: { eventId, userId: scannerUser.id },
      include: {
        user: { select: SAFE_ATTENDEE_SELECT },
      },
    });
  }

  async removeScanner(
    eventId: string,
    scannerUserId: string,
    currentUser: AuthenticatedActor,
  ) {
    await this.assertEventAccess(eventId, currentUser);

    const existing = await this.prisma.eventScanner.findUnique({
      where: {
        eventId_userId: { eventId, userId: scannerUserId },
      },
    });

    if (!existing) {
      throw new NotFoundException('Scanner assignment not found');
    }

    await this.prisma.eventScanner.delete({
      where: { id: existing.id },
    });
  }

  async getTeamMembers(currentUser: AuthenticatedActor) {
    const eventFilter: Prisma.EventWhereInput =
      currentUser.role === Role.ADMIN ? {} : { organizerId: currentUser.id };

    const assignments = await this.prisma.eventScanner.findMany({
      where: { event: eventFilter },
      include: {
        user: {
          select: {
            ...SAFE_ATTENDEE_SELECT,
            role: true,
            isActive: true,
          },
        },
        event: {
          select: {
            id: true,
            title: true,
            venue: true,
            status: true,
          },
        },
      },
      orderBy: { assignedAt: 'desc' },
    });

    const grouped = new Map<
      string,
      {
        user: {
          id: string;
          email: string;
          firstName: string | null;
          lastName: string | null;
          phoneNumber: string | null;
          role: Role;
          isActive: boolean;
        };
        events: Array<{
          id: string;
          title: string;
          venue: string;
          status: EventStatus;
          assignedAt: Date;
        }>;
      }
    >();

    for (const row of assignments) {
      const existing = grouped.get(row.userId);
      const evEntry = {
        id: row.event.id,
        title: row.event.title,
        venue: row.event.venue,
        status: row.event.status,
        assignedAt: row.assignedAt,
      };
      if (existing) {
        existing.events.push(evEntry);
      } else {
        grouped.set(row.userId, {
          user: row.user,
          events: [evEntry],
        });
      }
    }

    return Array.from(grouped.values());
  }

  async assignTeamMember(
    dto: AssignTeamMemberDto,
    currentUser: AuthenticatedActor,
  ) {
    const ownedEvents = await this.prisma.event.findMany({
      where:
        currentUser.role === Role.ADMIN ? {} : { organizerId: currentUser.id },
      select: { id: true, title: true, venue: true, status: true },
      orderBy: { startDate: 'asc' },
    });

    if (ownedEvents.length === 0) {
      throw new BadRequestException(
        'Create at least one event first before adding gate staff.',
      );
    }

    const ownedMap = new Map(ownedEvents.map((ev) => [ev.id, ev]));
    const targetIds =
      dto.eventIds && dto.eventIds.length > 0
        ? Array.from(new Set(dto.eventIds))
        : ownedEvents.map((ev) => ev.id);

    for (const evId of targetIds) {
      if (!ownedMap.has(evId)) {
        throw new ForbiddenException(
          'You can only assign staff to events created by your organization.',
        );
      }
    }

    const email = dto.email.trim().toLowerCase();
    let staffUser = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...SAFE_ATTENDEE_SELECT,
        role: true,
        isActive: true,
      },
    });

    if (!staffUser) {
      if (!dto.password || dto.password.length < 8) {
        throw new BadRequestException(
          `No user found for "${email}". Provide an initial password (min 8 characters) to create their Gate Scanner account.`,
        );
      }
      const passwordHash = await bcrypt.hash(dto.password, 10);
      staffUser = await this.prisma.user.create({
        data: {
          email,
          password: passwordHash,
          firstName: dto.firstName?.trim() || null,
          lastName: dto.lastName?.trim() || null,
          role: Role.SCANNER,
          isActive: true,
        },
        select: {
          ...SAFE_ATTENDEE_SELECT,
          role: true,
          isActive: true,
        },
      });
    } else {
      if (!staffUser.isActive) {
        throw new BadRequestException('This user account is currently suspended.');
      }
      if (staffUser.role !== Role.SCANNER) {
        throw new BadRequestException(
          `User "${email}" has role ${staffUser.role}. Create a dedicated staff email or ask System Admin to set their role to SCANNER.`,
        );
      }
    }

    await this.prisma.$transaction(
      targetIds.map((eventId) =>
        this.prisma.eventScanner.upsert({
          where: {
            eventId_userId: { eventId, userId: staffUser!.id },
          },
          update: {},
          create: {
            eventId,
            userId: staffUser!.id,
          },
        }),
      ),
    );

    const assignedRows = await this.prisma.eventScanner.findMany({
      where: {
        userId: staffUser.id,
        eventId: { in: targetIds },
      },
      include: {
        event: {
          select: { id: true, title: true, venue: true, status: true },
        },
      },
    });

    return {
      user: staffUser,
      events: assignedRows.map((r) => ({
        id: r.event.id,
        title: r.event.title,
        venue: r.event.venue,
        status: r.event.status,
        assignedAt: r.assignedAt,
      })),
    };
  }

  async removeTeamMember(
    scannerUserId: string,
    currentUser: AuthenticatedActor,
    eventId?: string,
  ) {
    if (eventId) {
      await this.removeScanner(eventId, scannerUserId, currentUser);
      return;
    }

    const eventFilter: Prisma.EventWhereInput =
      currentUser.role === Role.ADMIN ? {} : { organizerId: currentUser.id };

    const result = await this.prisma.eventScanner.deleteMany({
      where: {
        userId: scannerUserId,
        event: eventFilter,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException('Team assignment not found');
    }
  }

  async buildAttendeesCsv(
    eventId: string,
    currentUser: AuthenticatedActor,
    query: { status?: TicketStatus; search?: string } = {},
  ): Promise<string> {
    const attendees = await this.getEventAttendees(eventId, currentUser, query);

    const headers = [
      'Ticket Code',
      'Status',
      'Tier',
      'Tier Price (USD)',
      'Buyer Name',
      'Buyer Email',
      'Transferred To Email',
      'Buyer Phone',
      'Order ID',
      'Payment Ref',
      'Order Status',
      'Checked In At',
      'Checked In By',
      'Issued At',
    ];

    const rows = attendees.map((t) => {
      const buyerName = t.order.user
        ? [t.order.user.firstName, t.order.user.lastName]
            .filter(Boolean)
            .join(' ') || t.order.user.email
        : t.order.guestName || 'Guest';
      const buyerEmail = t.order.user?.email || t.order.guestEmail || '';
      const checkedBy = t.checkedInBy
        ? [t.checkedInBy.firstName, t.checkedInBy.lastName]
            .filter(Boolean)
            .join(' ') || t.checkedInBy.email
        : '';

      return [
        t.ticketCode,
        t.status,
        t.ticketType.name,
        Number(t.ticketType.price).toFixed(2),
        buyerName,
        buyerEmail,
        t.transferredToEmail || '',
        t.order.guestPhone || '',
        t.order.id,
        t.order.paymentReference || '',
        t.order.status,
        t.usedAt ? t.usedAt.toISOString() : '',
        checkedBy,
        t.createdAt.toISOString(),
      ];
    });

    return buildCsvString(headers, rows);
  }

  async buildOrdersCsv(
    currentUser: AuthenticatedActor,
    query: { status?: OrderStatus; search?: string } = {},
  ): Promise<string> {
    const pageSize = 200;
    const allOrders: Awaited<ReturnType<OrganizerService['getOrganizerOrders']>> =
      [];

    for (let page = 1; page <= 25; page += 1) {
      const batch = await this.getOrganizerOrders(currentUser, {
        ...query,
        page,
        limit: pageSize,
      });
      allOrders.push(...batch);
      if (batch.length < pageSize) {
        break;
      }
    }

    const headers = [
      'Order ID',
      'Payment Reference',
      'Order Status',
      'Buyer Name',
      'Buyer Email',
      'Buyer Phone',
      'Buyer Type',
      'Items Summary',
      'Discount Amount',
      'Total Amount',
      'Currency',
      'Payment Provider',
      'Payment Status',
      'Tran ID',
      'APV',
      'Created At',
      'Paid At',
    ];

    const rows = allOrders.map((o) => {
      const buyerName = o.user
        ? [o.user.firstName, o.user.lastName].filter(Boolean).join(' ') ||
          o.user.email
        : o.guestName || 'Guest';
      const buyerEmail = o.user?.email || o.guestEmail || '';
      const latestPayment = o.payments[0];
      const itemsSummary = o.items
        .map(
          (i) =>
            `${i.ticketType.event.title} - ${i.ticketType.name} x${i.quantity}`,
        )
        .join('; ');

      return [
        o.id,
        o.paymentReference || '',
        o.status,
        buyerName,
        buyerEmail,
        o.guestPhone || '',
        o.user ? 'Registered' : 'Guest',
        itemsSummary,
        Number(o.discountAmount ?? 0).toFixed(2),
        Number(o.totalAmount).toFixed(2),
        o.currency,
        latestPayment?.provider || '',
        latestPayment?.status || '',
        latestPayment?.tranId || '',
        latestPayment?.apv || '',
        o.createdAt.toISOString(),
        o.paidAt ? o.paidAt.toISOString() : '',
      ];
    });

    return buildCsvString(headers, rows);
  }

  private async assertEventAccess(
    eventId: string,
    currentUser: AuthenticatedActor,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });
    if (!event) {
      throw new NotFoundException(`Event with ID "${eventId}" not found`);
    }
    if (
      currentUser.role !== Role.ADMIN &&
      event.organizerId !== currentUser.id
    ) {
      throw new ForbiddenException(
        'You do not have permission to access analytics or attendees for this event',
      );
    }
    return event;
  }
}

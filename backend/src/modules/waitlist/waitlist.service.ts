import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventStatus, Role } from '@prisma/client';
import { AuthenticatedActor } from '../events/events.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { JoinWaitlistDto } from './dto/waitlist.dto';

@Injectable()
export class WaitlistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async joinWaitlist(eventId: string, dto: JoinWaitlistDto) {
    const tier = await this.prisma.ticketType.findUnique({
      where: { id: dto.ticketTypeId },
      include: { event: true },
    });

    if (!tier || tier.eventId !== eventId) {
      throw new NotFoundException(
        'Selected ticket tier was not found for this event',
      );
    }

    if (tier.event.status !== EventStatus.PUBLISHED) {
      throw new BadRequestException(
        'Waitlist is only available for published live events',
      );
    }

    if (tier.remainingQuantity > 0) {
      throw new BadRequestException(
        'Tickets are still available for this tier — you can reserve immediately',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const entry = await this.prisma.waitlistEntry.upsert({
      where: {
        ticketTypeId_email: {
          ticketTypeId: tier.id,
          email,
        },
      },
      update: {
        name: dto.name?.trim() || undefined,
      },
      create: {
        eventId,
        ticketTypeId: tier.id,
        email,
        name: dto.name?.trim() || null,
      },
    });

    return {
      joined: true,
      entry,
      message: `Added ${email} to the waitlist for "${tier.name}".`,
    };
  }

  async listEventWaitlist(eventId: string, currentUser: AuthenticatedActor) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizerId: true },
    });
    if (!event) {
      throw new NotFoundException(`Event with ID "${eventId}" not found`);
    }
    if (
      currentUser.role !== Role.ADMIN &&
      event.organizerId !== currentUser.id
    ) {
      throw new ForbiddenException(
        'You do not have access to waitlist records for this event',
      );
    }

    return this.prisma.waitlistEntry.findMany({
      where: { eventId },
      include: {
        ticketType: { select: { id: true, name: true, remainingQuantity: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async notifyReleasedTierSeats(ticketTypeIds: string[]): Promise<void> {
    if (
      ticketTypeIds.length === 0 ||
      typeof this.prisma.waitlistEntry?.findMany !== 'function'
    ) {
      return;
    }

    try {
      const pending = await this.prisma.waitlistEntry.findMany({
        where: {
          ticketTypeId: { in: ticketTypeIds },
          notifiedAt: null,
        },
        include: {
          event: { select: { id: true, title: true } },
          ticketType: { select: { id: true, name: true, remainingQuantity: true } },
        },
        take: 25,
      });

      const available = pending.filter((e) => e.ticketType.remainingQuantity > 0);
      if (available.length === 0) return;

      const now = new Date();
      for (const entry of available) {
        await this.notificationsService.sendWaitlistAvailableEmail({
          recipientEmail: entry.email,
          recipientName: entry.name,
          eventId: entry.event.id,
          eventTitle: entry.event.title,
          tierName: entry.ticketType.name,
        });
      }

      await this.prisma.waitlistEntry.updateMany({
        where: { id: { in: available.map((a) => a.id) } },
        data: { notifiedAt: now },
      });
    } catch {
      // Never block order cancellation or expiry sweep on waitlist notification errors
    }
  }
}

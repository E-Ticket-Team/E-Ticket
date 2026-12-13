import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthenticatedActor } from '../events/events.service';
import {
  AssignScannerDto,
  AssignTeamMemberDto,
} from './dto/assign-scanner.dto';
import {
  OrganizerQueryAttendeesDto,
  OrganizerQueryOrdersDto,
  OrganizerTeamEventQueryDto,
} from './dto/organizer-query.dto';
import { OrganizerService } from './organizer.service';

@ApiTags('Organizer')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ORGANIZER, Role.ADMIN)
@Controller('organizer')
export class OrganizerController {
  constructor(private readonly organizerService: OrganizerService) {}

  @Get('dashboard')
  @ApiOperation({
    summary: 'Get organizer dashboard summary, revenue metrics, and sales series',
  })
  getDashboard(@CurrentUser() user: AuthenticatedActor) {
    return this.organizerService.getDashboard(user);
  }

  @Get('orders/export')
  @ApiOperation({
    summary: 'Export organizer ticket sales and orders as CSV',
  })
  async exportOrders(
    @CurrentUser() user: AuthenticatedActor,
    @Query() query: OrganizerQueryOrdersDto,
    @Res() res: Response,
  ) {
    const csv = await this.organizerService.buildOrdersCsv(user, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="organizer-orders.csv"',
    );
    res.send(csv);
  }

  @Get('orders')
  @ApiOperation({
    summary: 'List orders referencing the organizer events',
  })
  getOrders(
    @CurrentUser() user: AuthenticatedActor,
    @Query() query: OrganizerQueryOrdersDto,
  ) {
    return this.organizerService.getOrganizerOrders(user, query);
  }

  @Get('events/:eventId/analytics')
  @ApiOperation({
    summary: 'Get per-event sales, tier distribution, and check-in analytics',
  })
  getEventAnalytics(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.organizerService.getEventAnalytics(eventId, user);
  }

  @Get('events/:eventId/attendees/export')
  @ApiOperation({
    summary: 'Export attendees and check-in statuses for an owned event as CSV',
  })
  async exportEventAttendees(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthenticatedActor,
    @Query() query: OrganizerQueryAttendeesDto,
    @Res() res: Response,
  ) {
    const csv = await this.organizerService.buildAttendeesCsv(
      eventId,
      user,
      query,
    );
    const safeId = eventId.replace(/[^a-zA-Z0-9_-]/g, '');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="attendees-${safeId || 'event'}.csv"`,
    );
    res.send(csv);
  }

  @Get('events/:eventId/attendees')
  @ApiOperation({
    summary: 'List attendees and ticket statuses for an owned event',
  })
  getEventAttendees(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthenticatedActor,
    @Query() query: OrganizerQueryAttendeesDto,
  ) {
    return this.organizerService.getEventAttendees(eventId, user, query);
  }

  @Get('events/:eventId/check-ins')
  @ApiOperation({
    summary: 'List gate check-in records for an owned event',
  })
  getEventCheckIns(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.organizerService.getEventCheckIns(eventId, user);
  }

  @Get('events/:eventId/scanners')
  @ApiOperation({
    summary: 'List scanner accounts authorized for an event',
  })
  getEventScanners(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.organizerService.getEventScanners(eventId, user);
  }

  @Post('events/:eventId/scanners')
  @ApiOperation({
    summary: 'Authorize a SCANNER user for an event by email',
  })
  assignScanner(
    @Param('eventId') eventId: string,
    @Body() dto: AssignScannerDto,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.organizerService.assignScanner(eventId, dto, user);
  }

  @Delete('events/:eventId/scanners/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Revoke a scanner assignment for an event',
  })
  removeScanner(
    @Param('eventId') eventId: string,
    @Param('userId') userId: string,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.organizerService.removeScanner(eventId, userId, user);
  }

  @Get('team')
  @ApiOperation({
    summary: 'List all authorized gate staff across organization events',
  })
  getTeam(@CurrentUser() user: AuthenticatedActor) {
    return this.organizerService.getTeamMembers(user);
  }

  @Post('team')
  @ApiOperation({
    summary: 'Add or assign a gate scanner staff user to created events',
  })
  assignTeamMember(
    @Body() dto: AssignTeamMemberDto,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.organizerService.assignTeamMember(dto, user);
  }

  @Delete('team/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Revoke staff event access across organization or specific event',
  })
  removeTeamMember(
    @Param('userId') userId: string,
    @CurrentUser() user: AuthenticatedActor,
    @Query() query: OrganizerTeamEventQueryDto,
  ) {
    return this.organizerService.removeTeamMember(userId, user, query.eventId);
  }
}

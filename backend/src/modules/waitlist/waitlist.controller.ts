import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthenticatedActor } from '../events/events.service';
import { JoinWaitlistDto } from './dto/waitlist.dto';
import { WaitlistService } from './waitlist.service';

@ApiTags('Waitlist')
@Controller()
export class WaitlistController {
  constructor(private readonly waitlistService: WaitlistService) {}

  @Post('events/:eventId/waitlist')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Join waitlist for a sold-out event ticket tier' })
  joinWaitlist(
    @Param('eventId') eventId: string,
    @Body() dto: JoinWaitlistDto,
  ) {
    return this.waitlistService.joinWaitlist(eventId, dto);
  }

  @Get('organizer/events/:eventId/waitlist')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List waitlist signups for an owned event' })
  listEventWaitlist(
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.waitlistService.listEventWaitlist(eventId, user);
  }
}

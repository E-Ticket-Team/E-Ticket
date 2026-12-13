import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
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
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthenticatedActor } from '../events/events.service';
import { CreatePromoDto, UpdatePromoDto, ValidatePromoDto } from './dto/promo.dto';
import { PromosService } from './promos.service';

@ApiTags('Promos')
@Controller('promos')
export class PromosController {
  constructor(private readonly promosService: PromosService) {}

  @Post('validate')
  @Public()
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Preview discount and total for a promo code before checkout' })
  validatePromo(@Body() dto: ValidatePromoDto) {
    return this.promosService.validatePromoPreview(dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List promo codes managed by organizer or administrator' })
  listPromos(@CurrentUser() user: AuthenticatedActor) {
    return this.promosService.listPromos(user);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Create a promotional discount code' })
  createPromo(
    @Body() dto: CreatePromoDto,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.promosService.createPromo(dto, user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Update promo code status or limits' })
  updatePromo(
    @Param('id') id: string,
    @Body() dto: UpdatePromoDto,
    @CurrentUser() user: AuthenticatedActor,
  ) {
    return this.promosService.updatePromo(id, dto, user);
  }
}

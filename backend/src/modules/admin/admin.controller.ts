import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  AdminCreateUserDto,
  AdminQueryAuditLogsDto,
  AdminQueryOrdersDto,
  AdminQueryTicketsDto,
  AdminQueryUsersDto,
  AdminRefundOrderDto,
  AdminUpdateUserDto,
} from './dto/admin-user.dto';
import { AdminService } from './admin.service';

@ApiTags('Admin')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get platform-wide statistics (Admin only)' })
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('users')
  @ApiOperation({ summary: 'List platform users with search & role filter' })
  listUsers(@Query() query: AdminQueryUsersDto) {
    return this.adminService.listUsers(query);
  }

  @Post('users')
  @ApiOperation({ summary: 'Create a platform user and assign role (Admin only)' })
  createUser(@Body() dto: AdminCreateUserDto) {
    return this.adminService.createUser(dto);
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Update user role or active status (Admin only)' })
  updateUser(
    @Param('id') id: string,
    @Body() dto: AdminUpdateUserDto,
    @CurrentUser('id') actingAdminId: string,
  ) {
    return this.adminService.updateUser(id, dto, actingAdminId);
  }

  @Get('orders')
  @ApiOperation({ summary: 'Monitor orders across the platform (Admin only)' })
  listOrders(@Query() query: AdminQueryOrdersDto) {
    return this.adminService.listOrders(query);
  }

  @Post('orders/:id/refund')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Refund a paid order or cancel a pending order as administrator (Admin only)',
  })
  refundOrder(
    @Param('id') id: string,
    @Body() dto: AdminRefundOrderDto,
    @CurrentUser('id') actingAdminId: string,
  ) {
    return this.adminService.refundOrder(id, dto, actingAdminId);
  }

  @Get('tickets')
  @ApiOperation({ summary: 'Monitor issued tickets across the platform (Admin only)' })
  listTickets(@Query() query: AdminQueryTicketsDto) {
    return this.adminService.listTickets(query);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Inspect platform security and operations audit logs (Admin only)' })
  listAuditLogs(@Query() query: AdminQueryAuditLogsDto) {
    return this.adminService.listAuditLogs(query);
  }
}

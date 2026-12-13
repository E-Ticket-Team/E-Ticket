import { ApiPropertyOptional } from '@nestjs/swagger';
import { OrderStatus, TicketStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CANONICAL_UUID_REGEX } from '../../../common/constants/uuid.constant';

export class OrganizerQueryOrdersDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({ default: 100, minimum: 1, maximum: 200 })
  @IsInt()
  @Min(1)
  @Max(200)
  @IsOptional()
  limit?: number = 100;

  @ApiPropertyOptional({ enum: OrderStatus })
  @IsEnum(OrderStatus)
  @IsOptional()
  status?: OrderStatus;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(120)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  search?: string;
}

export class OrganizerQueryAttendeesDto {
  @ApiPropertyOptional()
  @IsString()
  @MaxLength(120)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  search?: string;

  @ApiPropertyOptional()
  @IsString()
  @Matches(CANONICAL_UUID_REGEX, {
    message: 'ticketTypeId must be a valid UUID',
  })
  @IsOptional()
  ticketTypeId?: string;

  @ApiPropertyOptional({ enum: TicketStatus })
  @IsEnum(TicketStatus)
  @IsOptional()
  status?: TicketStatus;
}

export class OrganizerTeamEventQueryDto {
  @ApiPropertyOptional()
  @IsString()
  @Matches(CANONICAL_UUID_REGEX, {
    message: 'eventId must be a valid UUID',
  })
  @IsOptional()
  eventId?: string;
}

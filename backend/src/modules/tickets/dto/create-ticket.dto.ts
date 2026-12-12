import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CANONICAL_UUID_REGEX } from '../../../common/constants/uuid.constant';

export class CreateTicketTypeDto {
  @ApiProperty({ example: 'b0000000-0000-0000-0000-000000000001' })
  @IsString()
  @IsNotEmpty()
  @Matches(CANONICAL_UUID_REGEX, {
    message: 'eventId must be a valid UUID',
  })
  eventId: string;

  @ApiProperty({ example: 'VIP Access' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  name: string;

  @ApiPropertyOptional({
    example: 'Includes front-row seating and complimentary refreshments',
  })
  @IsString()
  @MaxLength(500)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  description?: string;

  @ApiProperty({ example: 45.0, minimum: 0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  price: number;

  @ApiProperty({ example: 100, minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(1000000)
  totalQuantity: number;
}

export class ValidateTicketDto {
  @ApiProperty({
    example: 'TKT-2026-VIP-001',
    description: 'Ticket code or signed ETK1 QR payload',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  ticketCode: string;

  @ApiPropertyOptional({
    example: 'b0000000-0000-0000-0000-000000000001',
    description: 'Optional event ID to verify the ticket belongs to the selected gate event',
  })
  @IsString()
  @Matches(CANONICAL_UUID_REGEX, {
    message: 'eventId must be a valid UUID',
  })
  @IsOptional()
  eventId?: string;
}

export class TransferTicketDto {
  @ApiProperty({ example: 'friend@example.com' })
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  recipientEmail: string;

  @ApiPropertyOptional({ example: 'Sokha Chan' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  recipientName?: string;
}

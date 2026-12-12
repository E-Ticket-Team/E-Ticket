import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DiscountType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CANONICAL_UUID_REGEX } from '../../../common/constants/uuid.constant';
import { OrderItemInputDto } from '../../orders/dto/create-order.dto';

export class CreatePromoDto {
  @ApiProperty({ example: 'EARLY20' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Promo code may only contain letters, numbers, hyphens, and underscores',
  })
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  code: string;

  @ApiPropertyOptional({ enum: DiscountType, default: DiscountType.PERCENTAGE })
  @IsEnum(DiscountType)
  @IsOptional()
  discountType?: DiscountType = DiscountType.PERCENTAGE;

  @ApiProperty({ example: 20 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10000)
  discountValue: number;

  @ApiPropertyOptional({ example: 'b0000000-0000-0000-0000-000000000001' })
  @IsString()
  @Matches(CANONICAL_UUID_REGEX, { message: 'eventId must be a valid UUID' })
  @IsOptional()
  eventId?: string;

  @ApiPropertyOptional({ example: 100 })
  @IsInt()
  @Min(1)
  @Max(1000000)
  @IsOptional()
  maxUses?: number;

  @ApiPropertyOptional({ example: '2026-12-31T23:59:59.000Z' })
  @IsDateString()
  @IsOptional()
  expiresAt?: string;
}

export class UpdatePromoDto {
  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsInt()
  @Min(1)
  @Max(1000000)
  @IsOptional()
  maxUses?: number;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  expiresAt?: string;
}

export class ValidatePromoDto {
  @ApiProperty({ example: 'EARLY20' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  code: string;

  @ApiProperty({ type: [OrderItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => OrderItemInputDto)
  items: OrderItemInputDto[];
}

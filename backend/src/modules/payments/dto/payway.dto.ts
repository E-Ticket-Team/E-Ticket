import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CANONICAL_UUID_REGEX } from '../../../common/constants/uuid.constant';
import { OrderItemInputDto } from '../../orders/dto/create-order.dto';

export class PayWayPrepareDto {
  @ApiPropertyOptional({
    example: 'd0000000-0000-0000-0000-000000000001',
    description: 'Existing pending order UUID (omit when submitting items directly)',
  })
  @IsOptional()
  @IsString()
  @Matches(CANONICAL_UUID_REGEX, {
    message: 'orderId must be a valid UUID',
  })
  orderId?: string;

  @ApiPropertyOptional({
    type: [OrderItemInputDto],
    description: 'Product/ticket tier IDs and quantities when preparing checkout directly',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OrderItemInputDto)
  items?: OrderItemInputDto[];

  @ApiPropertyOptional({ example: 'USD', description: 'Transaction currency' })
  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  currency?: string;

  @ApiPropertyOptional({ example: 'Dara' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  firstname?: string;

  @ApiPropertyOptional({ example: 'Sok' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastname?: string;

  @ApiPropertyOptional({ example: 'dara@gmail.com' })
  @IsOptional()
  @IsEmail()
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email?: string;

  @ApiPropertyOptional({ example: '+85512345678' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional({ example: 'Dara Sok' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  guestName?: string;

  @ApiPropertyOptional({ example: 'dara@gmail.com' })
  @IsOptional()
  @IsEmail()
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  guestEmail?: string;

  @ApiPropertyOptional({ example: '+85512345678' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  guestPhone?: string;

  @ApiPropertyOptional({ example: 'payway-idem-123' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  idempotencyKey?: string;

  @ApiPropertyOptional({ example: 'EARLY20' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  promoCode?: string;
}

export class PayWayVerifyDto {
  @ApiProperty({ example: 'd0000000-0000-0000-0000-000000000001' })
  @IsString()
  @Matches(CANONICAL_UUID_REGEX, {
    message: 'orderId must be a valid UUID',
  })
  orderId: string;

  @ApiPropertyOptional({ example: 'PW1M8B2A90F12ABCDE' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  tranId?: string;
}

export class PayWayCallbackDto {
  @ApiProperty({ example: 'PW1M8B2A90F12ABCDE' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  tran_id: string;

  @ApiPropertyOptional({ example: '753786' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  apv?: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  status?: string | number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  return_params?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  merchant_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  hash?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  amount?: string | number;
}

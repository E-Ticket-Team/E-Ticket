import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateTicketTypeDto {
  @ApiPropertyOptional({ example: 'VIP All-Access Pass' })
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: 'Front-row seating and backstage lounge' })
  @IsString()
  @MaxLength(500)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: 75.0, minimum: 0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  @IsOptional()
  price?: number;

  @ApiPropertyOptional({ example: 250, minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(1000000)
  @IsOptional()
  totalQuantity?: number;
}

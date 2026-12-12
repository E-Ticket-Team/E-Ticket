import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export enum EventStatusEnum {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
}

export class CreateEventDto {
  @ApiProperty({ example: 'Phnom Penh Music Festival 2026' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  title: string;

  @ApiPropertyOptional({
    example: 'An outdoor music concert celebrating contemporary artists.',
  })
  @IsString()
  @MaxLength(5000)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: 'Music' })
  @IsString()
  @MaxLength(80)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  category?: string;

  @ApiProperty({ example: 'Koh Pich Theater' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  venue: string;

  @ApiPropertyOptional({ example: 'Phnom Penh, Cambodia' })
  @IsString()
  @MaxLength(200)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  location?: string;

  @ApiPropertyOptional({ example: 'https://example.com/images/banner.jpg' })
  @IsString()
  @MaxLength(500)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  bannerUrl?: string;

  @ApiProperty({ example: '2026-12-25T18:00:00.000Z' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: '2026-12-25T23:00:00.000Z' })
  @IsDateString()
  endDate: string;

  @ApiPropertyOptional({ enum: EventStatusEnum, default: EventStatusEnum.DRAFT })
  @IsEnum(EventStatusEnum)
  @IsOptional()
  status?: EventStatusEnum;
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CANONICAL_UUID_REGEX } from '../../../common/constants/uuid.constant';

export class AssignScannerDto {
  @ApiProperty({ example: 'scanner@eticket.com' })
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email: string;
}

export class AssignTeamMemberDto extends AssignScannerDto {
  @ApiPropertyOptional({ example: 'Dara' })
  @IsString()
  @MaxLength(80)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Sok' })
  @IsString()
  @MaxLength(80)
  @Transform(({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  lastName?: string;

  @ApiPropertyOptional({
    minLength: 8,
    description: 'Required when registering a brand-new gate staff login',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @IsOptional()
  password?: string;

  @ApiPropertyOptional({
    type: [String],
    description:
      'Optional event UUIDs created by the organization; defaults to all created events',
  })
  @IsArray()
  @ArrayMaxSize(50)
  @Matches(CANONICAL_UUID_REGEX, {
    each: true,
    message: 'Each eventId must be a valid UUID',
  })
  @IsOptional()
  eventIds?: string[];
}

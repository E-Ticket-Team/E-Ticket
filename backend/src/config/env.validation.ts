import { plainToInstance } from 'class-transformer';
import {
  IsBooleanString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Min,
  validateSync,
} from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
  Provision = 'provision',
}

class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @IsNumber()
  @IsOptional()
  PORT: number = 4000;

  @IsString()
  @IsOptional()
  API_PREFIX: string = 'api/v1';

  @IsString()
  @IsOptional()
  CORS_ORIGIN: string = '*';

  @IsString()
  @IsOptional()
  FRONTEND_URL?: string = 'http://localhost:3000';

  @IsString()
  DATABASE_URL: string;

  @IsString()
  @IsOptional()
  JWT_SECRET?: string = 'eticket-jwt-secret-key-change-in-production-2026';

  @IsString()
  @IsOptional()
  JWT_EXPIRES_IN?: string = '7d';

  @IsString()
  @IsOptional()
  QR_SIGNING_SECRET?: string;

  @IsBooleanString()
  @IsOptional()
  COOKIE_SECURE?: string = 'false';

  @IsNumber()
  @Min(1)
  @IsOptional()
  ORDER_RESERVATION_MINUTES?: number = 15;

  @IsString()
  @IsOptional()
  GOOGLE_CLIENT_ID?: string;

  @IsString()
  @IsOptional()
  PAYWAY_MERCHANT_ID?: string;

  @IsString()
  @IsOptional()
  PAYWAY_API_KEY?: string;

  @IsUrl({ protocols: ['https'], require_protocol: true })
  @IsOptional()
  PAYWAY_PURCHASE_URL?: string;

  @IsUrl({ protocols: ['https'], require_protocol: true })
  @IsOptional()
  PAYWAY_CHECK_TRANSACTION_URL?: string;

  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  @IsOptional()
  PAYWAY_CALLBACK_URL?: string;

  @IsString()
  @Matches(/^[A-Za-z]{3}(,[A-Za-z]{3})*$/, {
    message: 'PAYWAY_ENABLED_CURRENCIES must be comma-separated 3-letter ISO currency codes (e.g. USD or USD,KHR)',
  })
  @IsOptional()
  PAYWAY_ENABLED_CURRENCIES?: string = 'USD';

  @IsBooleanString()
  @IsOptional()
  PAYWAY_ENABLE_PAYMENT_GATE?: string = 'false';
}

export function validate(config: Record<string, unknown>) {
  const cleanedConfig = { ...config };
  for (const optionalUrlKey of [
    'PAYWAY_PURCHASE_URL',
    'PAYWAY_CHECK_TRANSACTION_URL',
    'PAYWAY_CALLBACK_URL',
  ]) {
    if (cleanedConfig[optionalUrlKey] === '') {
      delete cleanedConfig[optionalUrlKey];
    }
  }

  const validatedConfig = plainToInstance(EnvironmentVariables, cleanedConfig, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(`Environment validation failed: ${errors.toString()}`);
  }

  return validatedConfig;
}

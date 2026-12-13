import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Trust immediate reverse-proxy (Nginx) so ThrottlerGuard evaluates real client IP addresses
  app.set('trust proxy', 1);

  const configService = app.get(ConfigService);
  const nodeEnv = configService.get<string>('nodeEnv', 'development');
  const port = configService.get<number>('port', 4000);
  const corsOrigin = configService.get<string>('corsOrigin', '*');
  const frontendUrl = configService.get<string>(
    'frontendUrl',
    'http://localhost:3000',
  );
  const apiPrefix = configService.get<string>('apiPrefix', 'api/v1');
  const enableSwagger = configService.get<boolean>('enableSwagger', false);
  const jwtSecret = configService.get<string>('jwt.secret', '');
  const qrSecret = configService.get<string>('jwt.qrSigningSecret', '');

  if (
    nodeEnv === 'production' &&
    (jwtSecret.includes('change-in-production') ||
      qrSecret.includes('change-in-production'))
  ) {
    logger.warn(
      'Default development JWT/QR signing secret detected in production. Rotate JWT_SECRET & QR_SIGNING_SECRET and set STRICT_PRODUCTION_SECRETS=true before live public launch.',
    );
  }

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    }),
  );
  app.use(cookieParser());

  // Narrow CORS in production to configured React origin(s); never allow wildcard '*' in production
  const effectiveCorsOrigin =
    nodeEnv === 'production' && corsOrigin.trim() === '*'
      ? frontendUrl
      : corsOrigin;

  if (nodeEnv === 'production' && corsOrigin.trim() === '*') {
    logger.warn(
      `Wildcard CORS_ORIGIN="*" is disabled in production; restricting CORS to FRONTEND_URL (${frontendUrl}).`,
    );
  }

  const allowedOrigins =
    effectiveCorsOrigin === '*'
      ? true
      : effectiveCorsOrigin
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'x-guest-token',
    ],
  });

  // Global Prefix (excluding /health and root / so they are available directly)
  app.setGlobalPrefix(apiPrefix, {
    exclude: ['health', ''],
  });

  // Global Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global Exception Filters (order: AllExceptionsFilter first, then HttpExceptionFilter)
  app.useGlobalFilters(new AllExceptionsFilter(), new HttpExceptionFilter());

  // Global Interceptors
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(),
  );

  // Enable graceful shutdown
  app.enableShutdownHooks();

  // Swagger OpenAPI Documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Universal E-Ticket API')
    .setDescription(
      'REST API documentation for the Universal E-Ticketing Platform backend',
    )
    .setVersion('1.1.0')
    .addTag('Health', 'Health checks and database connectivity monitoring')
    .addTag('Auth', 'Authentication, HttpOnly session cookies, and registration')
    .addTag('Events', 'Event discovery, pagination, and organizer event management')
    .addTag('Tickets', 'Ticket tier CRUD, digital passes, and atomic gate check-in')
    .addTag('Orders', 'Atomic inventory reservation, order tracking, and cancellation')
    .addTag('Payments', 'Idempotent payment processing and webhook handling')
    .addTag('Organizer', 'Organizer dashboard analytics, attendees, and scanner assignment')
    .addTag('Admin', 'Administrator platform monitoring and user management')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Enter your JWT Bearer token',
        in: 'header',
      },
      'JWT-auth',
    )
    .build();

  if (nodeEnv !== 'production' || enableSwagger) {
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(port);
  logger.log(`Server running at http://localhost:${port}`);
  logger.log(`Health check at http://localhost:${port}/health`);
  if (nodeEnv !== 'production' || enableSwagger) {
    logger.log(`Swagger documentation at http://localhost:${port}/api/docs`);
  }
}

bootstrap();

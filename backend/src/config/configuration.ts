export interface DatabaseConfig {
  url: string;
}

export interface JwtConfig {
  secret: string;
  expiresIn: string;
  qrSigningSecret: string;
  cookieSecure: boolean;
}

export interface OrderConfig {
  reservationMinutes: number;
}

export interface GoogleConfig {
  clientId: string;
}

export type PayWayEnvironment = 'sandbox' | 'production';

export interface PayWayConfig {
  environment?: PayWayEnvironment;
  merchantId: string;
  apiKey: string;
  purchaseUrl: string;
  checkTransactionUrl: string;
  callbackUrl: string;
  webhookSecret?: string;
  enabledCurrencies: string[];
  enablePaymentGate: boolean;
}

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  corsOrigin: string;
  frontendUrl: string;
  allowMockPayments: boolean;
  enableSwagger: boolean;
  strictProductionSecrets: boolean;
  database: DatabaseConfig;
  jwt: JwtConfig;
  orders: OrderConfig;
  google: GoogleConfig;
  payway: PayWayConfig;
  smtp?: SmtpConfig;
}

export const DEFAULT_PAYWAY_SANDBOX_PURCHASE_URL =
  'https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/purchase';
export const DEFAULT_PAYWAY_SANDBOX_CHECK_URL =
  'https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/check-transaction-2';

export default (): AppConfig => {
  const jwtSecret =
    process.env.JWT_SECRET || 'eticket-jwt-secret-key-change-in-production-2026';

  const enabledCurrenciesRaw = process.env.PAYWAY_ENABLED_CURRENCIES || 'USD';
  const enabledCurrencies = enabledCurrenciesRaw
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT, 10) || 4000,
    apiPrefix: process.env.API_PREFIX || 'api/v1',
    corsOrigin: process.env.CORS_ORIGIN || '*',
    frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:3000')
      .trim()
      .replace(/\/+$/, ''),
    allowMockPayments: process.env.ALLOW_MOCK_PAYMENTS === 'true',
    enableSwagger: process.env.ENABLE_SWAGGER === 'true',
    strictProductionSecrets: process.env.STRICT_PRODUCTION_SECRETS === 'true',
    database: {
      url:
        process.env.DATABASE_URL ||
        'postgresql://postgres:postgres@localhost:5432/eticket?schema=public',
    },
    jwt: {
      secret: jwtSecret,
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      qrSigningSecret: process.env.QR_SIGNING_SECRET || jwtSecret,
      cookieSecure: process.env.COOKIE_SECURE === 'true',
    },
    orders: {
      reservationMinutes:
        parseInt(process.env.ORDER_RESERVATION_MINUTES, 10) || 15,
    },
    google: {
      clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    },
    payway: {
      environment:
        (process.env.PAYWAY_ENVIRONMENT || 'sandbox').trim().toLowerCase() ===
        'production'
          ? 'production'
          : 'sandbox',
      merchantId: (process.env.PAYWAY_MERCHANT_ID || '').trim(),
      apiKey: (process.env.PAYWAY_API_KEY || '').trim(),
      purchaseUrl: (
        process.env.PAYWAY_PURCHASE_URL || DEFAULT_PAYWAY_SANDBOX_PURCHASE_URL
      ).trim(),
      checkTransactionUrl: (
        process.env.PAYWAY_CHECK_TRANSACTION_URL ||
        DEFAULT_PAYWAY_SANDBOX_CHECK_URL
      ).trim(),
      callbackUrl: (process.env.PAYWAY_CALLBACK_URL || '').trim(),
      webhookSecret: (process.env.WEBHOOK_SECRET || '').trim(),
      enabledCurrencies:
        enabledCurrencies.length > 0 ? enabledCurrencies : ['USD'],
      enablePaymentGate: process.env.PAYWAY_ENABLE_PAYMENT_GATE === 'true',
    },
    smtp: {
      host: (process.env.SMTP_HOST || '').trim(),
      port: parseInt(process.env.SMTP_PORT || '587', 10) || 587,
      user: (process.env.SMTP_USER || '').trim(),
      pass: (process.env.SMTP_PASS || '').trim(),
      from: (
        process.env.SMTP_FROM || 'Universal E-Ticket <noreply@eticket.com.kh>'
      ).trim(),
    },
  };
};

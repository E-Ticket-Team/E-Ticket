export type Role = 'ADMIN' | 'ORGANIZER' | 'CUSTOMER' | 'SCANNER';
export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'COMPLETED';
export type TicketStatus = 'VALID' | 'USED' | 'CANCELLED';
export type OrderStatus = 'PENDING' | 'PAID' | 'CANCELLED' | 'REFUNDED' | 'EXPIRED';
export type PaymentProvider = 'MOCK' | 'KHQR' | 'PAYWAY';
export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
export type PayWayVerificationOutcome =
  | 'APPROVED'
  | 'PENDING'
  | 'DECLINED'
  | 'CANCELLED'
  | 'REFUNDED';

export interface UserProfile {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  organizationName?: string | null;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
  role: Role;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GoogleAuthConfig {
  enabled: boolean;
  clientId: string | null;
}

export interface AuthResponse {
  user: UserProfile;
  accessToken: string;
  tokenType: string;
  expiresIn: string;
}

export interface UserSummary {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  organizationName?: string | null;
  phoneNumber?: string | null;
}

export interface TicketType {
  id: string;
  eventId: string;
  name: string;
  description: string | null;
  price: string | number;
  totalQuantity: number;
  remainingQuantity: number;
  createdAt: string;
  updatedAt: string;
  event?: EventItem;
}

export interface EventItem {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  venue: string;
  location: string | null;
  bannerUrl: string | null;
  startDate: string;
  endDate: string;
  status: EventStatus;
  organizerId: string;
  createdAt: string;
  updatedAt: string;
  organizer?: UserSummary;
  ticketTypes?: TicketType[];
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface OrderItemDetail {
  id: string;
  orderId: string;
  ticketTypeId: string;
  quantity: number;
  unitPrice: string | number;
  subtotal: string | number;
  ticketType: TicketType & { event: EventItem };
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  provider: PaymentProvider;
  amount: string | number;
  currency: string;
  status: PaymentStatus;
  idempotencyKey: string;
  providerReference: string | null;
  tranId?: string | null;
  apv?: string | null;
  gatewayStatusCode?: string | null;
  gatewayStatusText?: string | null;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface PayWayPrepareResult {
  purchaseUrl: string;
  tranId: string;
  formFields: Record<string, string>;
  payment: PaymentRecord;
  order: OrderSummary;
}

export interface PayWayVerifyResult {
  idempotentReplay: boolean;
  verificationStatus: PayWayVerificationOutcome;
  message: string;
  payment: PaymentRecord;
  order: OrderSummary;
}

export interface TicketDetail {
  id: string;
  orderId: string;
  ticketTypeId: string;
  ticketCode: string;
  qrPayload?: string;
  qrCode?: string | null;
  ownerUserId?: string | null;
  transferredToEmail?: string | null;
  transferredAt?: string | null;
  status: TicketStatus;
  usedAt: string | null;
  checkedInById?: string | null;
  checkedInBy?: UserSummary | null;
  createdAt: string;
  updatedAt: string;
  ticketType: TicketType & { event: EventItem };
  order?: OrderSummary;
}

export interface OrderSummary {
  id: string;
  userId: string | null;
  guestName?: string | null;
  guestEmail?: string | null;
  guestPhone?: string | null;
  guestToken?: string;
  promoCodeId?: string | null;
  discountAmount?: string | number;
  totalAmount: string | number;
  currency: string;
  status: OrderStatus;
  paymentReference: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
  user?: UserSummary;
  items?: OrderItemDetail[];
  payments?: PaymentRecord[];
  tickets?: TicketDetail[];
  _count?: { tickets: number };
}

export interface ProcessPaymentResult {
  idempotentReplay: boolean;
  payment: PaymentRecord;
  order: OrderSummary;
}

export interface ValidateTicketResponse {
  valid: boolean;
  message: string;
  ticket: TicketDetail;
}

export interface DatabaseHealth {
  status: 'up' | 'down';
  latencyMs: number;
  error?: string;
}

export interface HealthResponse {
  status: 'ok' | 'error';
  timestamp: string;
  uptime: number;
  environment: string;
  version: string;
  database: DatabaseHealth;
}

export interface EventQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  status?: string;
  startAfter?: string;
  endBefore?: string;
  sortBy?: 'startDate' | 'createdAt' | 'title';
  sortOrder?: 'asc' | 'desc';
  mine?: boolean;
}

export interface CreateEventPayload {
  title: string;
  description?: string;
  category?: string;
  venue: string;
  location?: string;
  bannerUrl?: string;
  startDate: string;
  endDate: string;
  status?: EventStatus;
}

export type UpdateEventPayload = Partial<CreateEventPayload>;

export interface CreateTicketTypePayload {
  eventId: string;
  name: string;
  description?: string;
  price: number;
  totalQuantity: number;
}

export interface UpdateTicketTypePayload {
  name?: string;
  description?: string;
  price?: number;
  totalQuantity?: number;
}

export interface OrganizerDashboardData {
  summary: {
    totalEvents: number;
    publishedEvents: number;
    draftEvents: number;
    ticketsSold: number;
    availableTickets: number;
    grossRevenue: string;
    refundedAmount: string;
    netRevenue: string;
    totalCheckIns: number;
    checkInRate: number;
  };
  revenuePolicy: string;
  salesOverTime: Array<{ date: string; tickets: number; revenue: string }>;
  eventBreakdown: Array<{
    eventId: string;
    title: string;
    status: EventStatus;
    startDate: string;
    venue: string;
    totalCapacity: number;
    remainingQuantity: number;
    ticketsSold: number;
    checkIns: number;
    checkInRate: number;
    grossRevenue: string;
    refundedAmount: string;
    netRevenue: string;
  }>;
}

export interface EventAnalyticsData {
  event: {
    id: string;
    title: string;
    status: EventStatus;
    startDate: string;
    endDate: string;
    venue: string;
  };
  summary: {
    totalCapacity: number;
    remainingQuantity: number;
    ticketsSold: number;
    checkIns: number;
    checkInRate: number;
    grossRevenue: string;
    refundedAmount: string;
    netRevenue: string;
  };
  tierDistribution: Array<{
    ticketTypeId: string;
    name: string;
    price: string | number;
    totalQuantity: number;
    remainingQuantity: number;
    soldCount: number;
    checkedInCount: number;
    cancelledCount: number;
    netRevenue: string;
  }>;
  salesOverTime: Array<{ date: string; tickets: number; revenue: string }>;
}

export interface EventScannerAssignment {
  id: string;
  eventId: string;
  userId: string;
  assignedAt: string;
  user: UserSummary;
}

export interface AdminOverviewData {
  users: {
    total: number;
    byRole: Record<Role, number>;
  };
  events: {
    total: number;
    published: number;
    draft?: number;
    cancelled?: number;
    completed?: number;
    totalCapacity?: number;
    remainingCapacity?: number;
    soldCapacity?: number;
  };
  orders: {
    total: number;
    paid: number;
    pending?: number;
    cancelled?: number;
    refunded?: number;
    expired?: number;
    grossVolume: string;
    netVolume: string;
  };
  tickets: {
    totalIssued: number;
    checkedIn: number;
    valid?: number;
    cancelled?: number;
  };
  salesOverTime?: Array<{
    date: string;
    paidOrders: number;
    tickets: number;
    revenue: string;
  }>;
}

export interface AdminUserRow extends UserProfile {
  _count?: {
    events: number;
    orders: number;
  };
}

export interface OrganizerTeamMember {
  user: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    phoneNumber: string | null;
    role: Role;
    isActive: boolean;
  };
  events: Array<{
    id: string;
    title: string;
    venue: string;
    status: EventStatus;
    assignedAt: string;
  }>;
}

export type DiscountType = 'PERCENTAGE' | 'FIXED';

export interface PromoCodeRecord {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: string | number;
  eventId: string | null;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
  event?: { id: string; title: string } | null;
}

export interface PromoValidationResult {
  valid: boolean;
  code: string;
  discountType: DiscountType;
  discountValue: string;
  subtotalAmount: string;
  discountAmount: string;
  totalAmount: string;
}

export interface WaitlistEntry {
  id: string;
  eventId: string;
  ticketTypeId: string;
  email: string;
  name: string | null;
  notifiedAt: string | null;
  createdAt: string;
  ticketType?: { id: string; name: string; remainingQuantity: number };
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    role: Role;
  } | null;
}

export interface TransferTicketResult {
  transferred: boolean;
  message: string;
  ticket: TicketDetail;
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  timestamp: string;
}

export interface ApiErrorEnvelope {
  success: false;
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp: string;
  path?: string;
  method?: string;
}

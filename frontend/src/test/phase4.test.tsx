import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TicketPassCard } from '../components/TicketPassCard';
import { AuthContext, type AuthContextValue } from '../contexts/AuthContext';
import { ToastProvider } from '../contexts/ToastContext';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { CheckoutPage } from '../pages/customer/CheckoutPage';
import { EventDetailPage } from '../pages/EventDetailPage';
import { EventAnalyticsPage } from '../pages/organizer/EventAnalyticsPage';
import { adminService } from '../services/admin.service';
import { eventsService } from '../services/events.service';
import { ordersService } from '../services/orders.service';
import { organizerService } from '../services/organizer.service';
import { promosService } from '../services/promos.service';
import { ticketsService } from '../services/tickets.service';
import type { EventItem, TicketDetail, UserProfile } from '../types/api';

function makeAuthValue(overrides?: Partial<AuthContextValue>): AuthContextValue {
  return {
    user: null,
    loading: false,
    isAuthenticated: false,
    sessionExpired: false,
    login: vi.fn(),
    googleLogin: vi.fn(),
    registerCustomer: vi.fn(),
    registerOrganization: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    clearSessionExpired: vi.fn(),
    ...overrides,
  };
}

const sampleCustomer: UserProfile = {
  id: 'cust-1',
  email: 'buyer@eticket.com',
  firstName: 'Dara',
  lastName: 'Sok',
  role: 'CUSTOMER',
  isActive: true,
  createdAt: '2026-11-15T08:00:00Z',
  updatedAt: '2026-11-15T08:00:00Z',
};

const sampleOrganizer: UserProfile = {
  ...sampleCustomer,
  id: 'org-1',
  email: 'org@eticket.com',
  organizationName: 'Khmer Events Co.',
  role: 'ORGANIZER',
};

const sampleAdmin: UserProfile = {
  ...sampleCustomer,
  id: 'adm-1',
  email: 'admin@eticket.com',
  role: 'ADMIN',
};

const sampleEvent: EventItem = {
  id: 'ev-1',
  title: 'Phnom Penh Indie Night',
  description: 'Live showcase.',
  category: 'Music',
  venue: 'Factory Phnom Penh',
  location: 'Phnom Penh',
  bannerUrl: null,
  startDate: '2027-03-10T12:00:00.000Z',
  endDate: '2027-03-10T16:00:00.000Z',
  status: 'PUBLISHED',
  organizerId: 'org-1',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 4 Features', () => {
  it('applies promo preview, submits promoCode on reserve, and handles sold-out waitlist signup on EventDetailPage', async () => {
    vi.spyOn(eventsService, 'getById').mockResolvedValue(sampleEvent);
    vi.spyOn(eventsService, 'list').mockResolvedValue({
      items: [],
      meta: { total: 0, page: 1, limit: 4, totalPages: 1 },
    });
    vi.spyOn(ticketsService, 'getTypesByEvent').mockResolvedValue([
      {
        id: 'tier-open',
        eventId: 'ev-1',
        name: 'General Admission',
        description: null,
        price: '20.00',
        totalQuantity: 100,
        remainingQuantity: 50,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'tier-soldout',
        eventId: 'ev-1',
        name: 'VIP Lounge',
        description: null,
        price: '60.00',
        totalQuantity: 10,
        remainingQuantity: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ]);
    const validateSpy = vi.spyOn(promosService, 'validate').mockResolvedValue({
      valid: true,
      code: 'EARLY25',
      discountType: 'PERCENTAGE',
      discountValue: '25.00',
      subtotalAmount: '20.00',
      discountAmount: '5.00',
      totalAmount: '15.00',
    });
    const createOrderSpy = vi.spyOn(ordersService, 'create').mockResolvedValue({
      id: 'ord-promo-1',
      userId: 'cust-1',
      totalAmount: '15.00',
      discountAmount: '5.00',
      currency: 'USD',
      status: 'PENDING',
      paymentReference: null,
      expiresAt: new Date(Date.now() + 900000).toISOString(),
      paidAt: null,
      cancelledAt: null,
      cancellationReason: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const joinWaitlistSpy = vi.spyOn(eventsService, 'joinWaitlist').mockResolvedValue({
      joined: true,
      message: 'Added to waitlist',
      entry: {
        id: 'wl-1',
        eventId: 'ev-1',
        ticketTypeId: 'tier-soldout',
        email: 'fan@gmail.com',
        name: 'Waitlist Fan',
        notifiedAt: null,
        createdAt: new Date().toISOString(),
      },
    });

    render(
      <ToastProvider>
        <AuthContext.Provider value={makeAuthValue({ user: sampleCustomer, isAuthenticated: true })}>
          <MemoryRouter initialEntries={['/events/ev-1']}>
            <Routes>
              <Route path="/events/:id" element={<EventDetailPage />} />
              <Route path="/checkout/:orderId" element={<div>Checkout Landed</div>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ToastProvider>,
    );

    await screen.findByText('General Admission');
    expect(screen.getByText('Sold Out')).toBeInTheDocument();

    // Join waitlist for sold-out VIP Lounge tier
    fireEvent.click(screen.getByRole('button', { name: 'Join Waitlist' }));
    fireEvent.change(screen.getByLabelText('Waitlist email address'), {
      target: { value: 'fan@gmail.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join Waitlist' }));

    await waitFor(() => {
      expect(joinWaitlistSpy).toHaveBeenCalledWith(
        'ev-1',
        expect.objectContaining({
          ticketTypeId: 'tier-soldout',
          email: 'fan@gmail.com',
        }),
      );
    });
    expect(await screen.findByText(/On waitlist/i)).toBeInTheDocument();

    // Select 1 ticket, apply EARLY25 promo, and reserve
    fireEvent.click(screen.getByLabelText('Increase General Admission'));
    fireEvent.change(screen.getByLabelText(/Promo Code/i), {
      target: { value: 'early25' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(validateSpy).toHaveBeenCalledWith({
        code: 'EARLY25',
        items: [{ ticketTypeId: 'tier-open', quantity: 1 }],
      });
    });
    expect(await screen.findByText('Promo Discount (EARLY25)')).toBeInTheDocument();
    expect(screen.getByText('-$5.00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continue to Checkout/i }));
    await waitFor(() => {
      expect(createOrderSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          promoCode: 'EARLY25',
          items: [{ ticketTypeId: 'tier-open', quantity: 1 }],
        }),
      );
    });
  });

  it('displays discount summary and $0 Confirm Free Reservation button on CheckoutPage', async () => {
    vi.spyOn(ordersService, 'getById').mockResolvedValue({
      id: 'ord-free-1',
      userId: 'cust-1',
      discountAmount: '20.00',
      totalAmount: '0.00',
      currency: 'USD',
      status: 'PENDING',
      paymentReference: null,
      expiresAt: new Date(Date.now() + 600000).toISOString(),
      paidAt: null,
      cancelledAt: null,
      cancellationReason: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      items: [
        {
          id: 'oi-1',
          orderId: 'ord-free-1',
          ticketTypeId: 'tier-open',
          quantity: 1,
          unitPrice: '20.00',
          subtotal: '20.00',
          ticketType: {
            id: 'tier-open',
            eventId: 'ev-1',
            name: 'General Admission',
            description: null,
            price: '20.00',
            totalQuantity: 100,
            remainingQuantity: 49,
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
            event: sampleEvent,
          },
        },
      ],
    });
    const confirmFreeSpy = vi.spyOn(ordersService, 'confirmFree').mockResolvedValue({
      id: 'ord-free-1',
      userId: 'cust-1',
      discountAmount: '20.00',
      totalAmount: '0.00',
      currency: 'USD',
      status: 'PAID',
      paymentReference: 'FREE-ORDFREE1',
      expiresAt: new Date(Date.now() + 600000).toISOString(),
      paidAt: new Date().toISOString(),
      cancelledAt: null,
      cancellationReason: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      items: [],
      tickets: [],
    });

    render(
      <ToastProvider>
        <AuthContext.Provider value={makeAuthValue({ user: sampleCustomer, isAuthenticated: true })}>
          <MemoryRouter initialEntries={['/checkout/ord-free-1']}>
            <Routes>
              <Route path="/checkout/:orderId" element={<CheckoutPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ToastProvider>,
    );

    expect(await screen.findByText('Promo Discount')).toBeInTheDocument();
    expect(screen.getByText('-$20.00')).toBeInTheDocument();
    const freeBtn = screen.getByRole('button', { name: /Confirm Free Reservation/i });
    fireEvent.click(freeBtn);

    await waitFor(() => {
      expect(confirmFreeSpy).toHaveBeenCalledWith('ord-free-1', null);
    });
    expect(await screen.findByText(/Payment Verified & Tickets Issued/i)).toBeInTheDocument();
  });

  it('supports TicketPassCard PNG pass button and ticket transfer workflow with rotated ticket code', async () => {
    const ticket: TicketDetail = {
      id: 'tkt-1',
      orderId: 'ord-1',
      ticketTypeId: 'tier-open',
      ticketCode: 'TKT-OLD-1111',
      qrPayload: 'ETK1.old',
      status: 'VALID',
      usedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ticketType: {
        id: 'tier-open',
        eventId: 'ev-1',
        name: 'VIP Pass',
        description: null,
        price: '50.00',
        totalQuantity: 10,
        remainingQuantity: 5,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        event: sampleEvent,
      },
      order: {
        id: 'ord-1',
        userId: 'cust-1',
        totalAmount: '50.00',
        currency: 'USD',
        status: 'PAID',
        paymentReference: 'PAY-1',
        expiresAt: null,
        paidAt: new Date().toISOString(),
        cancelledAt: null,
        cancellationReason: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };

    const transferSpy = vi.spyOn(ticketsService, 'transfer').mockResolvedValue({
      transferred: true,
      message: 'Ticket transferred to friend@example.com. Previous QR pass has been revoked.',
      ticket: {
        ...ticket,
        ticketCode: 'TKT-NEW-9999',
        qrPayload: 'ETK1.new',
        transferredToEmail: 'friend@example.com',
      },
    });

    render(
      <MemoryRouter>
        <TicketPassCard ticket={ticket} allowTransfer />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Download Pass (PNG)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Transfer' }));

    fireEvent.change(screen.getByLabelText('Recipient Email'), {
      target: { value: 'friend@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Ticket' }));

    await waitFor(() => {
      expect(transferSpy).toHaveBeenCalledWith('tkt-1', {
        recipientEmail: 'friend@example.com',
        recipientName: undefined,
      });
    });

    expect(await screen.findByText('TKT-NEW-9999')).toBeInTheDocument();
    expect(
      screen.getAllByText(/Transferred to friend@example.com/i).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('renders per-event analytics, waitlist list, and CSV export action on EventAnalyticsPage', async () => {
    vi.spyOn(organizerService, 'getEventAnalytics').mockResolvedValue({
      event: {
        id: 'ev-1',
        title: 'Phnom Penh Indie Night',
        status: 'PUBLISHED',
        startDate: '2027-03-10T12:00:00.000Z',
        endDate: '2027-03-10T16:00:00.000Z',
        venue: 'Factory Phnom Penh',
      },
      summary: {
        totalCapacity: 100,
        remainingQuantity: 40,
        ticketsSold: 60,
        checkIns: 45,
        checkInRate: 75,
        grossRevenue: '1200.00',
        refundedAmount: '0.00',
        netRevenue: '1200.00',
      },
      tierDistribution: [
        {
          ticketTypeId: 'tier-open',
          name: 'General Admission',
          price: '20.00',
          totalQuantity: 100,
          remainingQuantity: 40,
          soldCount: 60,
          checkedInCount: 45,
          cancelledCount: 0,
          netRevenue: '1200.00',
        },
      ],
      salesOverTime: [{ date: '2026-12-10', tickets: 60, revenue: '1200.00' }],
    });
    vi.spyOn(organizerService, 'getEventWaitlist').mockResolvedValue([
      {
        id: 'wl-1',
        eventId: 'ev-1',
        ticketTypeId: 'tier-open',
        email: 'waiting@gmail.com',
        name: 'Sokha Waitlist',
        notifiedAt: null,
        createdAt: '2026-12-12T05:00:00.000Z',
        ticketType: { id: 'tier-open', name: 'VIP', remainingQuantity: 0 },
      },
    ]);
    const csvSpy = vi
      .spyOn(organizerService, 'downloadAttendeesCsv')
      .mockResolvedValue(undefined);

    render(
      <ToastProvider>
        <AuthContext.Provider
          value={makeAuthValue({ user: sampleOrganizer, isAuthenticated: true })}
        >
          <MemoryRouter initialEntries={['/organizer/events/ev-1/analytics']}>
            <Routes>
              <Route path="/organizer/events/:id/analytics" element={<EventAnalyticsPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </ToastProvider>,
    );

    expect(await screen.findByText('Phnom Penh Indie Night')).toBeInTheDocument();
    expect(screen.getByText('60 / 100')).toBeInTheDocument();
    expect(screen.getByText('Sokha Waitlist')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Export Attendees CSV' }));
    await waitFor(() => {
      expect(csvSpy).toHaveBeenCalledWith('ev-1');
    });
  });

  it('loads and displays Audit Logs tab in AdminDashboardPage', async () => {
    vi.spyOn(adminService, 'getOverview').mockResolvedValue({
      users: { total: 5, byRole: { ADMIN: 1, ORGANIZER: 1, SCANNER: 1, CUSTOMER: 2 } },
      events: { total: 3, published: 2, remainingCapacity: 100 },
      orders: { total: 4, paid: 3, pending: 0, grossVolume: '100.00', netVolume: '100.00' },
      tickets: { totalIssued: 3, checkedIn: 1, valid: 2, cancelled: 0 },
      salesOverTime: [],
    });
    vi.spyOn(adminService, 'listOrders').mockResolvedValue({
      items: [],
      meta: { total: 0, page: 1, limit: 8, totalPages: 1 },
    });
    const auditSpy = vi.spyOn(adminService, 'listAuditLogs').mockResolvedValue({
      items: [
        {
          id: 'aud-1',
          actorId: 'cust-1',
          action: 'TICKET_TRANSFERRED',
          entityType: 'Ticket',
          entityId: 'tkt-1',
          metadata: { recipientEmail: 'friend@example.com' },
          createdAt: '2026-12-12T10:00:00.000Z',
          actor: {
            id: 'cust-1',
            email: 'buyer@eticket.com',
            firstName: 'Dara',
            lastName: 'Sok',
            role: 'CUSTOMER',
          },
        },
      ],
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    });

    render(
      <ToastProvider>
        <AuthContext.Provider value={makeAuthValue({ user: sampleAdmin, isAuthenticated: true })}>
          <MemoryRouter initialEntries={['/admin/audit']}>
            <AdminDashboardPage initialTab="audit" />
          </MemoryRouter>
        </AuthContext.Provider>
      </ToastProvider>,
    );

    expect(await screen.findByText('TICKET_TRANSFERRED')).toBeInTheDocument();
    expect(screen.getByText(/friend@example.com/)).toBeInTheDocument();
    expect(auditSpy).toHaveBeenCalled();
  });
});

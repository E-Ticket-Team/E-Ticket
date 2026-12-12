import type {
  EventAnalyticsData,
  EventScannerAssignment,
  OrderSummary,
  OrganizerDashboardData,
  OrganizerTeamMember,
  TicketDetail,
  TicketStatus,
  WaitlistEntry,
} from '../types/api';
import { API_V1, apiRequest, downloadCsv } from './api';

export const organizerService = {
  getDashboard(): Promise<OrganizerDashboardData> {
    return apiRequest<OrganizerDashboardData>(`${API_V1}/organizer/dashboard`);
  },

  getOrders(): Promise<OrderSummary[]> {
    return apiRequest<OrderSummary[]>(`${API_V1}/organizer/orders`);
  },

  getEventAnalytics(eventId: string): Promise<EventAnalyticsData> {
    return apiRequest<EventAnalyticsData>(
      `${API_V1}/organizer/events/${encodeURIComponent(eventId)}/analytics`,
    );
  },

  getEventAttendees(
    eventId: string,
    params?: { search?: string; ticketTypeId?: string; status?: TicketStatus | 'ALL' },
  ): Promise<TicketDetail[]> {
    const qs = new URLSearchParams();
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    if (params?.ticketTypeId && params.ticketTypeId !== 'ALL') {
      qs.set('ticketTypeId', params.ticketTypeId);
    }
    if (params?.status && params.status !== 'ALL') {
      qs.set('status', params.status);
    }
    const queryStr = qs.toString();
    return apiRequest<TicketDetail[]>(
      `${API_V1}/organizer/events/${encodeURIComponent(eventId)}/attendees${queryStr ? `?${queryStr}` : ''}`,
    );
  },

  getEventCheckIns(eventId: string): Promise<TicketDetail[]> {
    return apiRequest<TicketDetail[]>(
      `${API_V1}/organizer/events/${encodeURIComponent(eventId)}/check-ins`,
    );
  },

  getEventScanners(eventId: string): Promise<EventScannerAssignment[]> {
    return apiRequest<EventScannerAssignment[]>(
      `${API_V1}/organizer/events/${encodeURIComponent(eventId)}/scanners`,
    );
  },

  assignScanner(eventId: string, email: string): Promise<EventScannerAssignment> {
    return apiRequest<EventScannerAssignment>(
      `${API_V1}/organizer/events/${encodeURIComponent(eventId)}/scanners`,
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
    );
  },

  removeScanner(eventId: string, userId: string): Promise<void> {
    return apiRequest<void>(
      `${API_V1}/organizer/events/${encodeURIComponent(eventId)}/scanners/${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    );
  },

  getTeamMembers(): Promise<OrganizerTeamMember[]> {
    return apiRequest<OrganizerTeamMember[]>(`${API_V1}/organizer/team`);
  },

  assignTeamMember(payload: {
    email: string;
    firstName?: string;
    lastName?: string;
    password?: string;
    eventIds?: string[];
  }): Promise<OrganizerTeamMember> {
    return apiRequest<OrganizerTeamMember>(`${API_V1}/organizer/team`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  removeTeamMember(userId: string, eventId?: string): Promise<void> {
    const qs = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
    return apiRequest<void>(
      `${API_V1}/organizer/team/${encodeURIComponent(userId)}${qs}`,
      { method: 'DELETE' },
    );
  },

  getEventWaitlist(eventId: string): Promise<WaitlistEntry[]> {
    return apiRequest<WaitlistEntry[]>(
      `${API_V1}/organizer/events/${encodeURIComponent(eventId)}/waitlist`,
    );
  },

  downloadAttendeesCsv(
    eventId: string,
    params?: { search?: string; status?: TicketStatus | 'ALL' },
  ): Promise<void> {
    const qs = new URLSearchParams();
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    if (params?.status && params.status !== 'ALL') {
      qs.set('status', params.status);
    }
    const queryStr = qs.toString();
    return downloadCsv(
      `${API_V1}/organizer/events/${encodeURIComponent(eventId)}/attendees/export${queryStr ? `?${queryStr}` : ''}`,
      `attendees-${eventId.slice(0, 8)}.csv`,
    );
  },

  downloadOrdersCsv(params?: { status?: string; search?: string }): Promise<void> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    const queryStr = qs.toString();
    return downloadCsv(
      `${API_V1}/organizer/orders/export${queryStr ? `?${queryStr}` : ''}`,
      'organizer-orders.csv',
    );
  },
};

import type { Role } from '../../types/api';

export type AdminTab = 'overview' | 'events' | 'users' | 'orders' | 'tickets' | 'audit';
export type DonutMode = 'tickets' | 'orders' | 'users';

export const ADMIN_TAB_ROUTES: Record<AdminTab, string> = {
  overview: '/admin',
  events: '/admin/events',
  users: '/admin/users',
  orders: '/admin/orders',
  tickets: '/admin/tickets',
  audit: '/admin/audit',
};

export const ADMIN_TAB_TITLES: Record<AdminTab, string> = {
  overview: 'System Dashboard',
  events: 'All Platform Events',
  users: 'Users & Role Access',
  orders: 'Orders Monitor',
  tickets: 'Tickets Monitor',
  audit: 'Audit Logs',
};

export const ROLE_CAPABILITIES: Record<Role, { title: string; summary: string }> = {
  ADMIN: {
    title: 'Super Admin (Full System)',
    summary: 'All consoles, user/role creation, all events & gate scanning.',
  },
  ORGANIZER: {
    title: 'Organization Admin',
    summary: 'Create events, pricing tiers, buyers list, team & own gate scan.',
  },
  SCANNER: {
    title: 'Gate Staff (Scanner)',
    summary: 'QR & manual ticket check-in only for organization-assigned events.',
  },
  CUSTOMER: {
    title: 'Ticket Buyer',
    summary: 'Browse live events, book tickets & manage QR boarding passes.',
  },
};

export function formatDayShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate.slice(5);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  History,
  LayoutDashboard,
  Plus,
  Receipt,
  RefreshCw,
  ScanLine,
  Ticket,
  Users,
} from 'lucide-react';
import { AlertBanner } from '../../components/AlertBanner';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  ADMIN_TAB_ROUTES,
  ADMIN_TAB_TITLES,
  formatDayShort,
  type AdminTab,
  type DonutMode,
} from '../../components/admin/admin.constants';
import { AdminAuditTab } from '../../components/admin/AdminAuditTab';
import { AdminEventsTab } from '../../components/admin/AdminEventsTab';
import { AdminOrdersTab } from '../../components/admin/AdminOrdersTab';
import { AdminOverviewTab } from '../../components/admin/AdminOverviewTab';
import { AdminTicketsTab } from '../../components/admin/AdminTicketsTab';
import { AdminUsersTab } from '../../components/admin/AdminUsersTab';
import {
  CreateAdminUserModal,
  type CreateAdminUserValues,
} from '../../components/admin/CreateAdminUserModal';
import {
  DashboardShellLayout,
  type DashboardNavItem,
} from '../../components/dashboard/DashboardShellLayout';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../hooks/useAuth';
import { useDebounce } from '../../hooks/useDebounce';
import { adminService } from '../../services/admin.service';
import { ApiError } from '../../services/api';
import { eventsService } from '../../services/events.service';
import { paymentsService } from '../../services/payments.service';
import type {
  AdminOverviewData,
  AdminUserRow,
  AuditLogEntry,
  EventItem,
  EventStatus,
  OrderStatus,
  OrderSummary,
  PaginationMeta,
  Role,
  TicketDetail,
  TicketStatus,
} from '../../types/api';
import { formatCurrency } from '../../utils/format';

interface AdminDashboardPageProps {
  initialTab?: AdminTab;
}

export function AdminDashboardPage({
  initialTab = 'overview',
}: AdminDashboardPageProps) {
  const { user: actingAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [donutMode, setDonutMode] = useState<DonutMode>('tickets');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  function selectTab(nextTab: AdminTab) {
    setTab(nextTab);
    const targetRoute = ADMIN_TAB_ROUTES[nextTab];
    if (window.location.pathname !== targetRoute) {
      navigate(targetRoute);
    }
  }

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Events Governance state
  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsMeta, setEventsMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 12,
    totalPages: 1,
  });
  const [eventsPage, setEventsPage] = useState(1);
  const [eventsSearch, setEventsSearch] = useState('');
  const debouncedEventsSearch = useDebounce(eventsSearch, 300);
  const [eventsStatusFilter, setEventsStatusFilter] = useState<EventStatus | 'ALL'>('ALL');
  const [eventsLoading, setEventsLoading] = useState(false);
  const [updatingEventId, setUpdatingEventId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deletingEvent, setDeletingEvent] = useState(false);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: AdminUserRow;
    nextRole: Role;
  } | null>(null);
  const [updatingRole, setUpdatingRole] = useState(false);
  const [pendingToggleUser, setPendingToggleUser] = useState<AdminUserRow | null>(null);
  const [togglingUser, setTogglingUser] = useState(false);

  // Users Directory state
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [usersMeta, setUsersMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });
  const [usersPage, setUsersPage] = useState(1);
  const [userSearch, setUserSearch] = useState('');
  const debouncedUserSearch = useDebounce(userSearch, 300);
  const [roleFilter, setRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [usersLoading, setUsersLoading] = useState(false);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserError, setCreateUserError] = useState<string | null>(null);

  // Orders Monitor state (shared with Overview Buyers List)
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [orderPage, setOrderPage] = useState(1);
  const [orderPageSize, setOrderPageSize] = useState(8);
  const [orderSearch, setOrderSearch] = useState('');
  const debouncedOrderSearch = useDebounce(orderSearch, 300);
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [autoRefreshOrders, setAutoRefreshOrders] = useState(false);

  // Tickets Monitor state
  const [tickets, setTickets] = useState<TicketDetail[]>([]);
  const [ticketsMeta, setTicketsMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });
  const [ticketsPage, setTicketsPage] = useState(1);
  const [ticketSearch, setTicketSearch] = useState('');
  const debouncedTicketSearch = useDebounce(ticketSearch, 300);
  const [ticketStatusFilter, setTicketStatusFilter] = useState<TicketStatus | 'ALL'>('ALL');
  const [ticketsLoading, setTicketsLoading] = useState(false);

  // Audit Log state
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditMeta, setAuditMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [auditPage, setAuditPage] = useState(1);
  const [auditSearch, setAuditSearch] = useState('');
  const debouncedAuditSearch = useDebounce(auditSearch, 300);
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [auditEntityTypeFilter, setAuditEntityTypeFilter] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      setOverviewLoading(true);
      const data = await adminService.getOverview();
      setOverview(data);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load platform overview.');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadEvents = useCallback(async () => {
    try {
      setEventsLoading(true);
      const res = await eventsService.list({
        page: eventsPage,
        limit: 12,
        search: debouncedEventsSearch,
        status: eventsStatusFilter === 'ALL' ? undefined : eventsStatusFilter,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });
      setEvents(res.items);
      setEventsMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load platform events.');
    } finally {
      setEventsLoading(false);
    }
  }, [eventsPage, debouncedEventsSearch, eventsStatusFilter]);

  const loadUsers = useCallback(async () => {
    try {
      setUsersLoading(true);
      const res = await adminService.listUsers({
        page: usersPage,
        limit: 15,
        role: roleFilter,
        search: debouncedUserSearch,
      });
      setUsers(res.items);
      setUsersMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load user directory.');
    } finally {
      setUsersLoading(false);
    }
  }, [usersPage, roleFilter, debouncedUserSearch]);

  const loadOrders = useCallback(async () => {
    try {
      setOrdersLoading(true);
      const res = await adminService.listOrders({
        page: orderPage,
        limit: orderPageSize,
        status: orderStatusFilter === 'ALL' ? undefined : orderStatusFilter,
        search: debouncedOrderSearch,
      });
      setOrders(res.items);
      setOrdersTotal(res.meta.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load platform orders.');
    } finally {
      setOrdersLoading(false);
    }
  }, [orderPage, orderPageSize, orderStatusFilter, debouncedOrderSearch]);

  const loadTickets = useCallback(async () => {
    try {
      setTicketsLoading(true);
      const res = await adminService.listTickets({
        page: ticketsPage,
        limit: 15,
        status: ticketStatusFilter === 'ALL' ? undefined : ticketStatusFilter,
        search: debouncedTicketSearch,
      });
      setTickets(res.items);
      setTicketsMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load issued tickets.');
    } finally {
      setTicketsLoading(false);
    }
  }, [ticketsPage, ticketStatusFilter, debouncedTicketSearch]);

  const loadAuditLogs = useCallback(async () => {
    try {
      setAuditLoading(true);
      const res = await adminService.listAuditLogs({
        page: auditPage,
        limit: 20,
        action: auditActionFilter || undefined,
        entityType: auditEntityTypeFilter || undefined,
        search: debouncedAuditSearch,
      });
      setAuditLogs(res.items);
      setAuditMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load audit logs.');
    } finally {
      setAuditLoading(false);
    }
  }, [auditPage, auditActionFilter, auditEntityTypeFilter, debouncedAuditSearch]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'overview' || tab === 'orders') {
      loadOrders();
    }
  }, [tab, loadOrders]);

  useEffect(() => {
    if (tab === 'events') {
      loadEvents();
    }
  }, [tab, loadEvents]);

  useEffect(() => {
    if (tab === 'users') {
      loadUsers();
    }
  }, [tab, loadUsers]);

  useEffect(() => {
    if (tab === 'tickets') {
      loadTickets();
    }
  }, [tab, loadTickets]);

  useEffect(() => {
    if (tab === 'audit') {
      loadAuditLogs();
    }
  }, [tab, loadAuditLogs]);

  useEffect(() => {
    if (tab !== 'orders' || !autoRefreshOrders) return;
    const timer = window.setInterval(() => {
      loadOrders();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [tab, autoRefreshOrders, loadOrders]);

  async function refreshActiveTab() {
    const tasks: Array<Promise<unknown>> = [loadOverview()];
    if (tab === 'overview' || tab === 'orders') tasks.push(loadOrders());
    if (tab === 'events') tasks.push(loadEvents());
    if (tab === 'users') tasks.push(loadUsers());
    if (tab === 'tickets') tasks.push(loadTickets());
    if (tab === 'audit') tasks.push(loadAuditLogs());
    await Promise.all(tasks);
    showToast('Platform data refreshed.', { variant: 'info' });
  }

  async function handleConfirmRoleChange() {
    if (!pendingRoleChange) return;
    try {
      setUpdatingRole(true);
      const updated = await adminService.updateUser(pendingRoleChange.user.id, {
        role: pendingRoleChange.nextRole,
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === pendingRoleChange.user.id ? { ...u, ...updated } : u)),
      );
      showToast(`Updated ${updated.email} role to ${pendingRoleChange.nextRole}.`, {
        variant: 'success',
      });
      setPendingRoleChange(null);
      loadOverview();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update role.', {
        variant: 'error',
      });
      setPendingRoleChange(null);
    } finally {
      setUpdatingRole(false);
    }
  }

  async function handleConfirmToggleActive() {
    if (!pendingToggleUser) return;
    try {
      setTogglingUser(true);
      const updated = await adminService.updateUser(pendingToggleUser.id, {
        isActive: !pendingToggleUser.isActive,
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === pendingToggleUser.id ? { ...u, ...updated } : u)),
      );
      showToast(
        `${updated.email} is now ${updated.isActive ? 'ACTIVE' : 'SUSPENDED'}.`,
        { variant: 'info' },
      );
      setPendingToggleUser(null);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update status.', {
        variant: 'error',
      });
      setPendingToggleUser(null);
    } finally {
      setTogglingUser(false);
    }
  }

  async function handleCreateUser(values: CreateAdminUserValues): Promise<boolean> {
    try {
      setCreatingUser(true);
      setCreateUserError(null);
      const created = await adminService.createUser(values);
      showToast(`Created user ${created.email} (${created.role}).`, {
        variant: 'success',
      });
      setCreateUserOpen(false);
      await Promise.all([loadUsers(), loadOverview()]);
      return true;
    } catch (err) {
      setCreateUserError(
        err instanceof ApiError ? err.message : 'Unable to create user.',
      );
      return false;
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleEventStatusChange(event: EventItem, nextStatus: EventStatus) {
    try {
      setUpdatingEventId(event.id);
      await eventsService.update(event.id, { status: nextStatus });
      showToast(`Updated "${event.title}" to ${nextStatus}.`, { variant: 'success' });
      await Promise.all([loadEvents(), loadOverview()]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to update event status.', {
        variant: 'error',
      });
    } finally {
      setUpdatingEventId(null);
    }
  }

  async function handleConfirmDeleteEvent() {
    if (!deleteTarget) return;
    try {
      setDeletingEvent(true);
      await eventsService.remove(deleteTarget.id);
      showToast(`Deleted "${deleteTarget.title}".`, { variant: 'info' });
      setDeleteTarget(null);
      await Promise.all([loadEvents(), loadOverview()]);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to delete event.', {
        variant: 'error',
      });
      setDeleteTarget(null);
    } finally {
      setDeletingEvent(false);
    }
  }

  async function handleSyncPayWayOrder(orderId: string, tranId?: string) {
    try {
      setSyncingOrderId(orderId);
      const result = await paymentsService.verifyPayWayPayment({ orderId, tranId });
      showToast(result.message, {
        variant:
          result.verificationStatus === 'APPROVED'
            ? 'success'
            : result.verificationStatus === 'DECLINED' ||
                result.verificationStatus === 'CANCELLED'
              ? 'error'
              : 'info',
      });
      await Promise.all([loadOrders(), loadOverview()]);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to verify ABA PayWay status.',
        { variant: 'error' },
      );
    } finally {
      setSyncingOrderId(null);
    }
  }

  const pendingOrdersCount = overview?.orders.pending ?? 0;

  const navItems: DashboardNavItem[] = [
    {
      id: 'overview',
      label: 'Dashboard',
      icon: <LayoutDashboard size={17} />,
      active: tab === 'overview',
      onClick: () => selectTab('overview'),
    },
    {
      id: 'events',
      label: 'All Events',
      icon: <CalendarDays size={17} />,
      active: tab === 'events',
      badge: overview?.events.total,
      onClick: () => selectTab('events'),
    },
    {
      id: 'users',
      label: 'Users & Roles',
      icon: <Users size={17} />,
      active: tab === 'users',
      badge: overview?.users.total,
      onClick: () => selectTab('users'),
    },
    {
      id: 'orders',
      label: 'Orders Monitor',
      icon: <Receipt size={17} />,
      active: tab === 'orders',
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
      onClick: () => selectTab('orders'),
    },
    {
      id: 'tickets',
      label: 'Tickets Monitor',
      icon: <Ticket size={17} />,
      active: tab === 'tickets',
      onClick: () => selectTab('tickets'),
    },
    {
      id: 'audit',
      label: 'Audit Logs',
      icon: <History size={17} />,
      active: tab === 'audit',
      onClick: () => selectTab('audit'),
    },
  ];

  const secondaryNavItems: DashboardNavItem[] = [
    {
      id: 'organizer-studio',
      label: 'Organizer Studio',
      icon: <Building2 size={17} />,
      to: '/organizer',
    },
    {
      id: 'gate-scanner',
      label: 'Gate Scanner',
      icon: <ScanLine size={17} />,
      to: '/organizer/scanner',
    },
  ];

  const donutConfig = useMemo(() => {
    if (!overview) {
      return {
        centerPrimary: 0,
        centerSecondary: 0,
        centerCaption: 'No Data',
        segments: [],
      };
    }

    if (donutMode === 'orders') {
      const cancelledCombined =
        (overview.orders.cancelled ?? 0) + (overview.orders.expired ?? 0);
      return {
        centerPrimary: overview.orders.paid,
        centerSecondary: overview.orders.pending ?? 0,
        centerCaption: 'Paid / Pending',
        segments: [
          { id: 'paid', label: 'Paid Orders', value: overview.orders.paid, color: '#087F5B' },
          { id: 'pending', label: 'Pending Holds', value: overview.orders.pending ?? 0, color: '#F59E0B' },
          { id: 'refunded', label: 'Refunded', value: overview.orders.refunded ?? 0, color: '#0D9488' },
          { id: 'cancelled', label: 'Cancelled / Expired', value: cancelledCombined, color: '#DC2626' },
        ],
      };
    }

    if (donutMode === 'users') {
      return {
        centerPrimary: overview.users.total,
        centerSecondary: undefined,
        centerCaption: 'Registered Accounts',
        segments: [
          { id: 'customers', label: 'Customers', value: overview.users.byRole.CUSTOMER ?? 0, color: '#087F5B' },
          { id: 'organizers', label: 'Organizers', value: overview.users.byRole.ORGANIZER ?? 0, color: '#052E25' },
          { id: 'scanners', label: 'Scanners', value: overview.users.byRole.SCANNER ?? 0, color: '#14B8A6' },
          { id: 'admins', label: 'Admins', value: overview.users.byRole.ADMIN ?? 0, color: '#65A30D' },
        ],
      };
    }

    const validCount =
      overview.tickets.valid ??
      Math.max(0, overview.tickets.totalIssued - overview.tickets.checkedIn - (overview.tickets.cancelled ?? 0));
    const soldActive = validCount + overview.tickets.checkedIn;

    return {
      centerPrimary: soldActive,
      centerSecondary: overview.events.remainingCapacity ?? 0,
      centerCaption: 'Sold / Available',
      segments: [
        { id: 'valid', label: 'Valid Sold Passes', value: validCount, color: '#087F5B' },
        { id: 'used', label: 'Checked-In Passes', value: overview.tickets.checkedIn, color: '#052E25' },
        { id: 'available', label: 'Available Inventory', value: overview.events.remainingCapacity ?? 0, color: '#86EFAC' },
        { id: 'cancelled', label: 'Cancelled Tickets', value: overview.tickets.cancelled ?? 0, color: '#DC2626' },
      ],
    };
  }, [overview, donutMode]);

  const barGroups = useMemo(() => {
    const series = overview?.salesOverTime ?? [];
    return series.slice(-10).map((point) => ({
      label: formatDayShort(point.date),
      caption: `${point.date} · ${formatCurrency(point.revenue)}`,
      bars: [
        {
          key: 'tickets',
          label: 'Tickets Sold',
          color: '#087F5B',
          value: point.tickets,
        },
        {
          key: 'orders',
          label: 'Paid Orders',
          color: '#052E25',
          value: point.paidOrders,
        },
      ],
    }));
  }, [overview]);

  const checkInPercent =
    overview && overview.tickets.totalIssued > 0
      ? Math.round((overview.tickets.checkedIn / overview.tickets.totalIssued) * 100)
      : 0;

  return (
    <DashboardShellLayout
      pageTitle={ADMIN_TAB_TITLES[tab]}
      workspaceLabel="Admin Console"
      roleTitle="Super Admin"
      navItems={navItems}
      secondaryNavItems={secondaryNavItems}
      notificationCount={pendingOrdersCount}
      notificationTitle={
        pendingOrdersCount > 0
          ? `${pendingOrdersCount} pending order(s) — click to review`
          : 'No pending orders'
      }
      onNotificationClick={() => {
        setOrderStatusFilter(pendingOrdersCount > 0 ? 'PENDING' : 'ALL');
        setOrderPage(1);
        selectTab('orders');
      }}
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshActiveTab}
            className="btn btn-secondary btn-sm"
          >
            <RefreshCw size={14} className={overviewLoading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <Link to="/organizer/events/new" className="btn btn-primary btn-sm">
            <Plus size={15} />
            <span>New Event</span>
          </Link>
        </div>
      }
    >
      {error && (
        <AlertBanner
          variant="error"
          message={error}
          action={
            <button
              type="button"
              onClick={refreshActiveTab}
              className="btn btn-secondary btn-sm"
            >
              Retry
            </button>
          }
        />
      )}

      {tab === 'overview' && (
        <AdminOverviewTab
          overview={overview}
          overviewLoading={overviewLoading}
          pendingOrdersCount={pendingOrdersCount}
          checkInPercent={checkInPercent}
          donutMode={donutMode}
          onDonutModeChange={setDonutMode}
          donutConfig={donutConfig}
          barGroups={barGroups}
          orders={orders}
          ordersLoading={ordersLoading}
          ordersTotal={ordersTotal}
          orderPage={orderPage}
          orderPageSize={orderPageSize}
          orderSearch={orderSearch}
          orderStatusFilter={orderStatusFilter}
          syncingOrderId={syncingOrderId}
          onSelectTab={selectTab}
          onSyncPayWayOrder={handleSyncPayWayOrder}
          onOrderPageChange={setOrderPage}
          onOrderPageSizeChange={(nextSize) => {
            setOrderPageSize(nextSize);
            setOrderPage(1);
          }}
          onOrderSearchChange={(q) => {
            setOrderSearch(q);
            setOrderPage(1);
          }}
          onOrderStatusFilterChange={(st) => {
            setOrderStatusFilter(st);
            setOrderPage(1);
          }}
        />
      )}

      {tab === 'events' && (
        <AdminEventsTab
          events={events}
          eventsMeta={eventsMeta}
          eventsSearch={eventsSearch}
          eventsStatusFilter={eventsStatusFilter}
          eventsLoading={eventsLoading}
          updatingEventId={updatingEventId}
          onSearchChange={(q) => {
            setEventsSearch(q);
            setEventsPage(1);
          }}
          onStatusFilterChange={(st) => {
            setEventsStatusFilter(st);
            setEventsPage(1);
          }}
          onPageChange={setEventsPage}
          onEventStatusChange={handleEventStatusChange}
          onRequestDelete={setDeleteTarget}
        />
      )}

      {tab === 'users' && (
        <AdminUsersTab
          overview={overview}
          users={users}
          usersMeta={usersMeta}
          actingAdminId={actingAdmin?.id}
          userSearch={userSearch}
          roleFilter={roleFilter}
          usersLoading={usersLoading}
          onSearchChange={(q) => {
            setUserSearch(q);
            setUsersPage(1);
          }}
          onRoleFilterChange={(nextRole) => {
            setRoleFilter(nextRole);
            setUsersPage(1);
          }}
          onPageChange={setUsersPage}
          onOpenCreateUser={() => {
            setCreateUserError(null);
            setCreateUserOpen(true);
          }}
          onRoleChange={(userId, nextRole) => {
            const target = users.find((u) => u.id === userId);
            if (target && target.role !== nextRole) {
              setPendingRoleChange({ user: target, nextRole });
            }
          }}
          onToggleActive={(target) => setPendingToggleUser(target)}
        />
      )}

      {tab === 'orders' && (
        <AdminOrdersTab
          orders={orders}
          ordersLoading={ordersLoading}
          ordersTotal={ordersTotal}
          orderPage={orderPage}
          orderPageSize={orderPageSize}
          orderSearch={orderSearch}
          orderStatusFilter={orderStatusFilter}
          syncingOrderId={syncingOrderId}
          autoRefreshOrders={autoRefreshOrders}
          onToggleAutoRefresh={() => setAutoRefreshOrders((prev) => !prev)}
          onSyncPayWayOrder={handleSyncPayWayOrder}
          onOrderPageChange={setOrderPage}
          onOrderPageSizeChange={(nextSize) => {
            setOrderPageSize(nextSize);
            setOrderPage(1);
          }}
          onOrderSearchChange={(q) => {
            setOrderSearch(q);
            setOrderPage(1);
          }}
          onOrderStatusFilterChange={(st) => {
            setOrderStatusFilter(st);
            setOrderPage(1);
          }}
        />
      )}

      {tab === 'tickets' && (
        <AdminTicketsTab
          tickets={tickets}
          ticketsMeta={ticketsMeta}
          ticketSearch={ticketSearch}
          ticketStatusFilter={ticketStatusFilter}
          ticketsLoading={ticketsLoading}
          onSearchChange={(q) => {
            setTicketSearch(q);
            setTicketsPage(1);
          }}
          onStatusFilterChange={(st) => {
            setTicketStatusFilter(st);
            setTicketsPage(1);
          }}
          onPageChange={setTicketsPage}
        />
      )}

      {tab === 'audit' && (
        <AdminAuditTab
          logs={auditLogs}
          meta={auditMeta}
          loading={auditLoading}
          search={auditSearch}
          actionFilter={auditActionFilter}
          entityTypeFilter={auditEntityTypeFilter}
          onSearchChange={(q) => {
            setAuditSearch(q);
            setAuditPage(1);
          }}
          onActionFilterChange={(action) => {
            setAuditActionFilter(action);
            setAuditPage(1);
          }}
          onEntityTypeFilterChange={(entityType) => {
            setAuditEntityTypeFilter(entityType);
            setAuditPage(1);
          }}
          onPageChange={setAuditPage}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Platform Event?"
        message={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" and remove its ticket tiers? Events with active sold tickets are protected from deletion.`
            : ''
        }
        confirmLabel="Delete Event"
        busy={deletingEvent}
        onConfirm={handleConfirmDeleteEvent}
        onCancel={() => !deletingEvent && setDeleteTarget(null)}
      />

      <ConfirmModal
        open={Boolean(pendingRoleChange)}
        title="Change User Role?"
        confirmTone="primary"
        message={
          pendingRoleChange
            ? `Change ${pendingRoleChange.user.email} from ${pendingRoleChange.user.role} to ${pendingRoleChange.nextRole}? This immediately changes workspace permissions.`
            : ''
        }
        confirmLabel={
          pendingRoleChange ? `Set Role: ${pendingRoleChange.nextRole}` : 'Update Role'
        }
        busy={updatingRole}
        onConfirm={handleConfirmRoleChange}
        onCancel={() => !updatingRole && setPendingRoleChange(null)}
      />

      <ConfirmModal
        open={Boolean(pendingToggleUser)}
        title={pendingToggleUser?.isActive ? 'Suspend User Account?' : 'Activate User Account?'}
        confirmTone={pendingToggleUser?.isActive ? 'danger' : 'primary'}
        message={
          pendingToggleUser
            ? pendingToggleUser.isActive
              ? `Suspend ${pendingToggleUser.email}? They will immediately lose sign-in and workspace access.`
              : `Re-activate ${pendingToggleUser.email} and restore their workspace access?`
            : ''
        }
        confirmLabel={pendingToggleUser?.isActive ? 'Suspend Account' : 'Activate Account'}
        busy={togglingUser}
        onConfirm={handleConfirmToggleActive}
        onCancel={() => !togglingUser && setPendingToggleUser(null)}
      />

      <CreateAdminUserModal
        open={createUserOpen}
        creating={creatingUser}
        error={createUserError}
        onClose={() => !creatingUser && setCreateUserOpen(false)}
        onSubmit={handleCreateUser}
      />
    </DashboardShellLayout>
  );
}

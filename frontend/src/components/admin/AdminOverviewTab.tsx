import { CalendarDays, DollarSign, Ticket, Users } from 'lucide-react';
import type {
  AdminOverviewData,
  OrderStatus,
  OrderSummary,
} from '../../types/api';
import { formatCurrency } from '../../utils/format';
import { BuyersListCard } from '../dashboard/BuyersListCard';
import { DashboardKpiCard } from '../dashboard/DashboardKpiCard';
import { DonutBreakdownCard } from '../dashboard/DonutBreakdownCard';
import { SalesBarAnalyticsCard } from '../dashboard/SalesBarAnalyticsCard';
import type { AdminTab, DonutMode } from './admin.constants';

interface AdminOverviewTabProps {
  overview: AdminOverviewData | null;
  overviewLoading?: boolean;
  pendingOrdersCount: number;
  checkInPercent: number;
  donutMode: DonutMode;
  onDonutModeChange: (mode: DonutMode) => void;
  donutConfig: {
    centerPrimary: number;
    centerSecondary?: number;
    centerCaption: string;
    segments: Array<{ id: string; label: string; value: number; color: string }>;
  };
  barGroups: Array<{
    label: string;
    caption: string;
    bars: Array<{ key: string; label: string; color: string; value: number }>;
  }>;
  orders: OrderSummary[];
  ordersLoading: boolean;
  ordersTotal: number;
  orderPage: number;
  orderPageSize: number;
  orderSearch: string;
  orderStatusFilter: OrderStatus | 'ALL';
  syncingOrderId: string | null;
  onSelectTab: (tab: AdminTab) => void;
  onSyncPayWayOrder: (orderId: string, tranId?: string) => Promise<void>;
  onOrderPageChange: (page: number) => void;
  onOrderPageSizeChange: (size: number) => void;
  onOrderSearchChange: (q: string) => void;
  onOrderStatusFilterChange: (st: OrderStatus | 'ALL') => void;
}

export function AdminOverviewTab({
  overview,
  overviewLoading = false,
  pendingOrdersCount,
  checkInPercent,
  donutMode,
  onDonutModeChange,
  donutConfig,
  barGroups,
  orders,
  ordersLoading,
  ordersTotal,
  orderPage,
  orderPageSize,
  orderSearch,
  orderStatusFilter,
  syncingOrderId,
  onSelectTab,
  onSyncPayWayOrder,
  onOrderPageChange,
  onOrderPageSizeChange,
  onOrderSearchChange,
  onOrderStatusFilterChange,
}: AdminOverviewTabProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <DashboardKpiCard
          label="Total Users"
          value={overviewLoading && !overview ? '...' : (overview?.users.total ?? 0)}
          deltaText={`${overview?.users.byRole.ORGANIZER ?? 0} org · ${overview?.users.byRole.CUSTOMER ?? 0} buyers`}
          deltaTone="neutral"
          icon={<Users size={17} />}
          actionLabel="Manage users and roles"
          onAction={() => onSelectTab('users')}
        />
        <DashboardKpiCard
          label="System Events"
          value={overviewLoading && !overview ? '...' : (overview?.events.total ?? 0)}
          deltaText={`${overview?.events.published ?? 0} live · ${overview?.events.draft ?? 0} draft`}
          deltaTone="positive"
          icon={<CalendarDays size={17} />}
          actionLabel="Manage all events"
          onAction={() => onSelectTab('events')}
        />
        <DashboardKpiCard
          label="Net Platform Volume"
          value={overviewLoading && !overview ? '...' : formatCurrency(overview?.orders.netVolume ?? 0)}
          deltaText={`${overview?.orders.paid ?? 0} paid · ${pendingOrdersCount} pending`}
          deltaTone="positive"
          icon={<DollarSign size={17} />}
          actionLabel="Inspect orders monitor"
          onAction={() => onSelectTab('orders')}
        />
        <DashboardKpiCard
          label="Tickets Issued"
          value={overviewLoading && !overview ? '...' : (overview?.tickets.totalIssued ?? 0)}
          deltaText={`${overview?.tickets.checkedIn ?? 0} checked in (${checkInPercent}%)`}
          deltaTone={checkInPercent >= 20 ? 'positive' : 'warning'}
          icon={<Ticket size={17} />}
          actionLabel="Inspect issued tickets"
          onAction={() => onSelectTab('tickets')}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5">
          <DonutBreakdownCard
            title="Platform Breakdown"
            subtitle="Inventory & role distribution across the system"
            centerPrimary={donutConfig.centerPrimary}
            centerSecondary={donutConfig.centerSecondary}
            centerCaption={donutConfig.centerCaption}
            segments={donutConfig.segments}
            headerSlot={
              <div className="inline-flex rounded-xl bg-[#F1F6F1] p-0.5 border border-[#E3EBE5]">
                {(['tickets', 'orders', 'users'] as DonutMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onDonutModeChange(mode)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize transition ${
                      donutMode === mode
                        ? 'bg-white text-[#087F5B] shadow-sm'
                        : 'text-[#64766D] hover:text-[#052E25]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            }
          />
        </div>

        <div className="xl:col-span-7">
          <SalesBarAnalyticsCard
            title="Platform Sales Analytics"
            subtitle="Daily settled ticket volume & paid orders"
            groups={barGroups}
            emptyMessage="No paid orders settled yet. Daily sales trends appear after your first completed checkout."
            headerSlot={
              <button
                type="button"
                onClick={() => onSelectTab('orders')}
                className="h-7 px-3 rounded-lg border border-[#C8D6CD] bg-[#FAFCFA] hover:bg-[#E7F5EE] text-[11px] font-bold text-[#052E25] transition"
              >
                Full Orders
              </button>
            }
          />
        </div>
      </div>

      <BuyersListCard
        title="Buyers List"
        subtitle="Platform-wide ticket reservations, contact numbers, and settlement statuses."
        orders={orders}
        loading={ordersLoading}
        onSyncPayWayOrder={onSyncPayWayOrder}
        syncingOrderId={syncingOrderId}
        serverPagination={{
          total: ordersTotal,
          page: orderPage,
          pageSize: orderPageSize,
          onPageChange: onOrderPageChange,
          onPageSizeChange: onOrderPageSizeChange,
          search: orderSearch,
          onSearchChange: onOrderSearchChange,
          statusFilter: orderStatusFilter,
          onStatusFilterChange: onOrderStatusFilterChange,
        }}
      />
    </div>
  );
}

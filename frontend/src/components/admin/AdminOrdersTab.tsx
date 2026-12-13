import { RefreshCw } from 'lucide-react';
import type { OrderStatus, OrderSummary } from '../../types/api';
import { BuyersListCard } from '../dashboard/BuyersListCard';

interface AdminOrdersTabProps {
  orders: OrderSummary[];
  ordersLoading: boolean;
  ordersTotal: number;
  orderPage: number;
  orderPageSize: number;
  orderSearch: string;
  orderStatusFilter: OrderStatus | 'ALL';
  syncingOrderId: string | null;
  autoRefreshOrders: boolean;
  onToggleAutoRefresh: () => void;
  onSyncPayWayOrder: (orderId: string, tranId?: string) => Promise<void>;
  onOrderPageChange: (page: number) => void;
  onOrderPageSizeChange: (size: number) => void;
  onOrderSearchChange: (q: string) => void;
  onOrderStatusFilterChange: (st: OrderStatus | 'ALL') => void;
}

export function AdminOrdersTab({
  orders,
  ordersLoading,
  ordersTotal,
  orderPage,
  orderPageSize,
  orderSearch,
  orderStatusFilter,
  syncingOrderId,
  autoRefreshOrders,
  onToggleAutoRefresh,
  onSyncPayWayOrder,
  onOrderPageChange,
  onOrderPageSizeChange,
  onOrderSearchChange,
  onOrderStatusFilterChange,
}: AdminOrdersTabProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="bg-white border border-[#E3EBE5] rounded-2xl px-4 py-3 shadow-[0_2px_10px_rgba(5,46,37,0.04)] flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#53665E]">
          Sync pending ABA PayWay checkouts manually or enable periodic polling every 15 seconds.
        </div>
        <button
          type="button"
          onClick={onToggleAutoRefresh}
          aria-pressed={autoRefreshOrders}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
            autoRefreshOrders
              ? 'bg-[#E7F5EE] border-[#087F5B]/30 text-[#087F5B]'
              : 'bg-[#F6F8F5] border-[#C8D6CD] text-[#53665E] hover:text-[#052E25]'
          }`}
        >
          <RefreshCw size={13} className={autoRefreshOrders ? 'animate-spin' : ''} />
          <span>{autoRefreshOrders ? 'Auto-refresh: ON (15s)' : 'Auto-refresh (15s)'}</span>
        </button>
      </div>

      <BuyersListCard
        title="Platform Orders & Buyers List"
        subtitle="Complete payment references, buyer phone contacts, and order settlement history across all organizers."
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

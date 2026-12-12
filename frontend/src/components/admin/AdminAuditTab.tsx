import { History, Search } from 'lucide-react';
import type { AuditLogEntry, PaginationMeta } from '../../types/api';
import { formatDateTime } from '../../utils/format';
import { Pagination } from '../common/Pagination';

interface AdminAuditTabProps {
  logs: AuditLogEntry[];
  meta: PaginationMeta;
  loading: boolean;
  search: string;
  actionFilter: string;
  entityTypeFilter: string;
  onSearchChange: (q: string) => void;
  onActionFilterChange: (action: string) => void;
  onEntityTypeFilterChange: (entityType: string) => void;
  onPageChange: (page: number) => void;
}

export function AdminAuditTab({
  logs,
  meta,
  loading,
  search,
  actionFilter,
  entityTypeFilter,
  onSearchChange,
  onActionFilterChange,
  onEntityTypeFilterChange,
  onPageChange,
}: AdminAuditTabProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="bg-white border border-[#E3EBE5] rounded-2xl p-4 shadow-[0_2px_10px_rgba(5,46,37,0.04)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#82948B] pointer-events-none"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search actor email, entity ID, action..."
              aria-label="Search audit logs"
              className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#C8D6CD] bg-[#FAFCFA] text-xs font-medium text-[#102A21] focus:outline-none focus:border-[#087F5B] focus:bg-white"
            />
          </div>

          <select
            aria-label="Filter audit logs by entity type"
            value={entityTypeFilter}
            onChange={(e) => onEntityTypeFilterChange(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#C8D6CD] bg-[#FAFCFA] text-xs font-semibold text-[#102A21]"
          >
            <option value="">All Entities</option>
            <option value="User">User</option>
            <option value="Event">Event</option>
            <option value="Order">Order</option>
            <option value="Ticket">Ticket</option>
            <option value="PromoCode">PromoCode</option>
          </select>

          <select
            aria-label="Filter audit logs by action"
            value={actionFilter}
            onChange={(e) => onActionFilterChange(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#C8D6CD] bg-[#FAFCFA] text-xs font-semibold text-[#102A21]"
          >
            <option value="">All Actions</option>
            <option value="ADMIN_USER_CREATED">Admin Created User</option>
            <option value="ADMIN_USER_UPDATED">Admin Updated User</option>
            <option value="EVENT_STATUS_UPDATED">Event Status Updated</option>
            <option value="ORDER_REFUNDED">Order Refunded</option>
            <option value="TICKET_TRANSFERRED">Ticket Transferred</option>
            <option value="PROMO_CREATED">Promo Created</option>
            <option value="PROMO_UPDATED">Promo Updated</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-[#64766D] tabular-nums">
          {meta.total} {meta.total === 1 ? 'record' : 'records'}
        </div>
      </div>

      <div className="bg-white border border-[#E3EBE5] rounded-2xl shadow-[0_2px_10px_rgba(5,46,37,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E3EBE5] bg-[#FAFCFA] text-[11px] font-bold uppercase tracking-wider text-[#64766D]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Entity</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3EF] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#53665E]">
                    Loading audit log entries...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[#53665E]">
                    <History size={22} className="mx-auto mb-2 text-[#82948B]" />
                    <div className="font-semibold text-[#052E25]">No audit events match your filters</div>
                    <div className="text-[11.5px] mt-0.5">
                      Sensitive account, ticket transfer, refund, and promo actions appear here automatically.
                    </div>
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAFCFA] transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap text-[#53665E]">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      {entry.actor ? (
                        <div>
                          <div className="font-semibold text-[#052E25]">{entry.actor.email}</div>
                          <div className="text-[11px] text-[#64766D]">{entry.actor.role}</div>
                        </div>
                      ) : (
                        <span className="text-[#64766D]">System</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E7F5EE] text-[#052E25] font-mono text-[11px] font-semibold">
                        {entry.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-semibold text-[#102A21]">{entry.entityType}</span>
                      <span className="block font-mono text-[10.5px] text-[#64766D]">
                        {entry.entityId.slice(0, 14)}
                      </span>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      {entry.metadata ? (
                        <code className="text-[11px] text-[#3B5248] break-all">
                          {Object.entries(entry.metadata)
                            .map(([k, v]) => `${k}: ${String(v ?? '')}`)
                            .join(' · ')}
                        </code>
                      ) : (
                        <span className="text-[#82948B]">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination meta={meta} onPageChange={onPageChange} />
      </div>
    </div>
  );
}

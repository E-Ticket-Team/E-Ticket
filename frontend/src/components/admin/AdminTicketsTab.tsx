import { Search } from 'lucide-react';
import type { PaginationMeta, TicketDetail, TicketStatus } from '../../types/api';
import {
  formatBuyerEmail,
  formatBuyerName,
  formatBuyerPhone,
  formatDateTime,
} from '../../utils/format';
import { Pagination } from '../common/Pagination';
import { StatusBadge } from '../StatusBadge';

interface AdminTicketsTabProps {
  tickets: TicketDetail[];
  ticketsMeta: PaginationMeta;
  ticketSearch: string;
  ticketStatusFilter: TicketStatus | 'ALL';
  ticketsLoading: boolean;
  onSearchChange: (q: string) => void;
  onStatusFilterChange: (status: TicketStatus | 'ALL') => void;
  onPageChange: (page: number) => void;
}

export function AdminTicketsTab({
  tickets,
  ticketsMeta,
  ticketSearch,
  ticketStatusFilter,
  ticketsLoading,
  onSearchChange,
  onStatusFilterChange,
  onPageChange,
}: AdminTicketsTabProps) {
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
              value={ticketSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search ticket code, buyer name, email..."
              aria-label="Search issued tickets"
              className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#C8D6CD] bg-[#FAFCFA] text-xs font-medium text-[#102A21] focus:outline-none focus:border-[#087F5B] focus:bg-white"
            />
          </div>

          <select
            aria-label="Filter tickets by status"
            value={ticketStatusFilter}
            onChange={(e) =>
              onStatusFilterChange(e.target.value as TicketStatus | 'ALL')
            }
            className="h-9 px-3 rounded-xl border border-[#C8D6CD] bg-[#FAFCFA] text-xs font-semibold text-[#102A21]"
          >
            <option value="ALL">All Ticket States</option>
            <option value="VALID">Valid</option>
            <option value="USED">Checked In (Used)</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-[#64766D]">
          <strong className="text-[#052E25]">{ticketsMeta.total}</strong> tickets tracked
        </div>
      </div>

      <div className="bg-white border border-[#E3EBE5] rounded-2xl shadow-[0_2px_10px_rgba(5,46,37,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          {ticketsLoading ? (
            <div className="p-8 text-center text-sm text-[#64766D]">
              Loading issued tickets...
            </div>
          ) : tickets.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#64766D]">
              No tickets match your current filter.
            </div>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-[#F6F8F5] border-b border-[#E3EBE5]">
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Ticket Code
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Buyer &amp; Phone
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Email
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Event &amp; Tier
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Status
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Checked In At
                  </th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-[#E3EBE5] last:border-b-0 hover:bg-[#FAFCFA] transition-colors"
                  >
                    <td className="py-3.5 px-4 text-xs font-mono font-bold text-[#052E25] whitespace-nowrap">
                      {t.ticketCode}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="font-semibold text-[#102A21]">
                        {formatBuyerName(t.order)}
                      </div>
                      <div className="text-[11px] text-[#82948B] tabular-nums">
                        {formatBuyerPhone(t.order)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#53665E]">
                      {formatBuyerEmail(t.order)}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="font-semibold text-[#102A21]">
                        {t.ticketType.event.title}
                      </div>
                      <div className="text-[11px] text-[#82948B]">
                        {t.ticketType.name}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#53665E] tabular-nums whitespace-nowrap">
                      {formatDateTime(t.usedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Pagination meta={ticketsMeta} onPageChange={onPageChange} />
    </div>
  );
}

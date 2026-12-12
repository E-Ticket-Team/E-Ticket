import { Link } from 'react-router-dom';
import { CalendarDays, Edit3, Eye, Search, Trash2 } from 'lucide-react';
import type { EventItem, EventStatus, PaginationMeta } from '../../types/api';
import {
  formatDateTime,
  formatPersonName,
  getEventCapacitySummary,
} from '../../utils/format';
import { Pagination } from '../common/Pagination';
import { StatusBadge } from '../StatusBadge';

interface AdminEventsTabProps {
  events: EventItem[];
  eventsMeta: PaginationMeta;
  eventsSearch: string;
  eventsStatusFilter: EventStatus | 'ALL';
  eventsLoading: boolean;
  updatingEventId: string | null;
  onSearchChange: (q: string) => void;
  onStatusFilterChange: (status: EventStatus | 'ALL') => void;
  onPageChange: (page: number) => void;
  onEventStatusChange: (event: EventItem, nextStatus: EventStatus) => void;
  onRequestDelete: (event: EventItem) => void;
}

export function AdminEventsTab({
  events,
  eventsMeta,
  eventsSearch,
  eventsStatusFilter,
  eventsLoading,
  updatingEventId,
  onSearchChange,
  onStatusFilterChange,
  onPageChange,
  onEventStatusChange,
  onRequestDelete,
}: AdminEventsTabProps) {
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
              value={eventsSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search event title, venue, category..."
              aria-label="Search platform events"
              className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#C8D6CD] bg-[#FAFCFA] text-xs font-medium text-[#102A21] focus:outline-none focus:border-[#087F5B] focus:bg-white"
            />
          </div>

          <select
            aria-label="Filter platform events by status"
            value={eventsStatusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as EventStatus | 'ALL')}
            className="h-9 px-3 rounded-xl border border-[#C8D6CD] bg-[#FAFCFA] text-xs font-semibold text-[#102A21]"
          >
            <option value="ALL">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-[#64766D]">
          Showing <strong className="text-[#052E25]">{eventsMeta.total}</strong> total events
        </div>
      </div>

      <div className="bg-white border border-[#E3EBE5] rounded-2xl shadow-[0_2px_10px_rgba(5,46,37,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          {eventsLoading ? (
            <div className="p-8 text-center text-sm text-[#64766D]">
              Loading platform events...
            </div>
          ) : events.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#64766D]">
              No events match the current filter.
            </div>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-[#F6F8F5] border-b border-[#E3EBE5]">
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Event
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Organizer
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Venue &amp; Schedule
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Inventory
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Status
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-bold uppercase tracking-wider text-[#53665E]">
                    Governance
                  </th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => {
                  const cap = getEventCapacitySummary(ev);
                  const soldPct = cap.total > 0 ? Math.round((cap.sold / cap.total) * 100) : 0;
                  const busy = updatingEventId === ev.id;
                  return (
                    <tr
                      key={ev.id}
                      className="border-b border-[#E3EBE5] last:border-b-0 hover:bg-[#FAFCFA] transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          {ev.bannerUrl ? (
                            <img
                              src={ev.bannerUrl}
                              alt=""
                              className="w-11 h-11 rounded-xl object-cover border border-[#E3EBE5] shrink-0"
                            />
                          ) : (
                            <span className="w-11 h-11 rounded-xl bg-[#E7F5EE] text-[#087F5B] flex items-center justify-center shrink-0">
                              <CalendarDays size={18} />
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="text-[13px] font-bold text-[#052E25] truncate max-w-[220px]">
                              {ev.title}
                            </div>
                            <div className="text-[11px] text-[#64766D]">
                              {ev.category || 'Uncategorized'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#102A21]">
                        <div className="font-semibold">
                          {formatPersonName(ev.organizer)}
                        </div>
                        <div className="text-[11px] text-[#82948B]">
                          {ev.organizer?.email || ev.organizerId.slice(0, 8)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#53665E]">
                        <div className="font-medium text-[#102A21]">{ev.venue}</div>
                        <div className="text-[11px] text-[#82948B] tabular-nums">
                          {formatDateTime(ev.startDate)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 min-w-[140px]">
                        <div className="flex items-center justify-between text-xs font-semibold tabular-nums mb-1">
                          <span className="text-[#052E25]">{cap.sold} sold</span>
                          <span className="text-[#82948B]">/ {cap.total}</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#EFF4F0] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#087F5B]"
                            style={{ width: `${Math.min(100, soldPct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={ev.status} />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <select
                            aria-label={`Status for ${ev.title}`}
                            value={ev.status}
                            disabled={busy}
                            onChange={(e) =>
                              onEventStatusChange(ev, e.target.value as EventStatus)
                            }
                            className="h-8 px-2 rounded-lg border border-[#C8D6CD] bg-white text-xs font-semibold text-[#102A21]"
                          >
                            <option value="PUBLISHED">PUBLISHED</option>
                            <option value="DRAFT">DRAFT</option>
                            <option value="COMPLETED">COMPLETED</option>
                            <option value="CANCELLED">CANCELLED</option>
                          </select>
                          <Link
                            to={`/organizer/events/${ev.id}/edit`}
                            className="btn btn-secondary btn-sm"
                            title="Edit event and tiers"
                          >
                            <Edit3 size={13} />
                          </Link>
                          <Link
                            to={`/events/${ev.id}`}
                            className="btn btn-secondary btn-sm"
                            title="View public event page"
                          >
                            <Eye size={13} />
                          </Link>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            title="Delete event"
                            onClick={() => onRequestDelete(ev)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Pagination meta={eventsMeta} onPageChange={onPageChange} />
    </div>
  );
}

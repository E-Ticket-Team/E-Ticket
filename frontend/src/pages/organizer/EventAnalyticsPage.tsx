import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  DollarSign,
  Download,
  Ticket,
  Users,
} from 'lucide-react';
import { ApiError } from '@/services/api';
import { organizerService } from '@/services/organizer.service';
import type { EventAnalyticsData, WaitlistEntry } from '@/types/api';
import { formatCurrency, formatDateRange, formatDateTime } from '@/utils/format';
import { AlertBanner } from '@/components/AlertBanner';
import { StatusBadge } from '@/components/StatusBadge';
import { Skeleton } from '@/components/common/Skeleton';
import { OrganizerWorkspaceLayout } from '@/components/dashboard/OrganizerWorkspaceLayout';
import { useToast } from '@/contexts/ToastContext';

export function EventAnalyticsPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();

  const [analytics, setAnalytics] = useState<EventAnalyticsData | null>(null);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const [data, wl] = await Promise.all([
        organizerService.getEventAnalytics(id),
        organizerService.getEventWaitlist(id).catch(() => []),
      ]);
      setAnalytics(data);
      setWaitlist(wl);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load event analytics.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  async function handleExportAttendees() {
    if (!id) return;
    try {
      setExportingCsv(true);
      await organizerService.downloadAttendeesCsv(id);
      showToast('Downloaded attendee CSV export.', { variant: 'success' });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to export attendees CSV.', {
        variant: 'error',
      });
    } finally {
      setExportingCsv(false);
    }
  }

  return (
    <OrganizerWorkspaceLayout pageTitle="Event Analytics">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <Link
          to="/organizer"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#53665E] hover:text-[#052E25]"
        >
          <ArrowLeft size={16} />
          <span>Back to Organization Studio</span>
        </Link>

        {analytics && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportAttendees}
              disabled={exportingCsv}
              className="btn btn-secondary btn-sm"
            >
              <Download size={14} />
              <span>{exportingCsv ? 'Exporting...' : 'Export Attendees CSV'}</span>
            </button>
            <Link
              to={`/organizer/events/${analytics.event.id}/edit`}
              className="btn btn-primary btn-sm"
            >
              Edit Event &amp; Tiers
            </Link>
          </div>
        )}
      </div>

      {error && (
        <AlertBanner
          variant="error"
          message={error}
          action={
            <button type="button" onClick={loadAnalytics} className="btn btn-secondary btn-sm">
              Retry
            </button>
          }
        />
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <Skeleton height={110} />
          <Skeleton height={110} />
          <Skeleton height={110} />
          <Skeleton height={110} />
        </div>
      ) : analytics ? (
        <div className="flex flex-col gap-6">
          <div className="bg-white border border-[#E3EBE5] rounded-2xl p-5 shadow-[0_2px_10px_rgba(5,46,37,0.04)] flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap mb-1">
                <h2 className="text-xl font-extrabold text-[#052E25]">
                  {analytics.event.title}
                </h2>
                <StatusBadge status={analytics.event.status} />
              </div>
              <p className="text-xs text-[#53665E]">
                {analytics.event.venue} ·{' '}
                {formatDateRange(analytics.event.startDate, analytics.event.endDate)}
              </p>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64766D]">
                Remaining Capacity
              </div>
              <div className="text-lg font-extrabold text-[#052E25] tabular-nums">
                {analytics.summary.remainingQuantity} / {analytics.summary.totalCapacity}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E3EBE5] rounded-2xl p-4 shadow-[0_2px_8px_rgba(5,46,37,0.03)]">
              <div className="flex items-center justify-between text-xs font-semibold text-[#64766D] mb-2">
                <span>Tickets Sold</span>
                <Ticket size={15} className="text-[#087F5B]" />
              </div>
              <div className="text-2xl font-extrabold text-[#052E25] tabular-nums">
                {analytics.summary.ticketsSold}
              </div>
            </div>

            <div className="bg-white border border-[#E3EBE5] rounded-2xl p-4 shadow-[0_2px_8px_rgba(5,46,37,0.03)]">
              <div className="flex items-center justify-between text-xs font-semibold text-[#64766D] mb-2">
                <span>Gate Check-Ins</span>
                <CheckCircle2 size={15} className="text-[#087F5B]" />
              </div>
              <div className="text-2xl font-extrabold text-[#052E25] tabular-nums">
                {analytics.summary.checkIns}{' '}
                <span className="text-xs font-bold text-[#087F5B]">
                  ({analytics.summary.checkInRate}%)
                </span>
              </div>
            </div>

            <div className="bg-white border border-[#E3EBE5] rounded-2xl p-4 shadow-[0_2px_8px_rgba(5,46,37,0.03)]">
              <div className="flex items-center justify-between text-xs font-semibold text-[#64766D] mb-2">
                <span>Gross Revenue</span>
                <DollarSign size={15} className="text-[#087F5B]" />
              </div>
              <div className="text-2xl font-extrabold text-[#052E25] tabular-nums">
                {formatCurrency(analytics.summary.grossRevenue)}
              </div>
            </div>

            <div className="bg-white border border-[#E3EBE5] rounded-2xl p-4 shadow-[0_2px_8px_rgba(5,46,37,0.03)]">
              <div className="flex items-center justify-between text-xs font-semibold text-[#64766D] mb-2">
                <span>Net Revenue</span>
                <BarChart3 size={15} className="text-[#087F5B]" />
              </div>
              <div className="text-2xl font-extrabold text-[#052E25] tabular-nums">
                {formatCurrency(analytics.summary.netRevenue)}
              </div>
              {Number(analytics.summary.refundedAmount) > 0 && (
                <div className="text-[11px] text-[#64766D] mt-0.5">
                  Refunded: {formatCurrency(analytics.summary.refundedAmount)}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E3EBE5] rounded-2xl p-5 shadow-[0_2px_10px_rgba(5,46,37,0.04)]">
            <h3 className="text-sm font-extrabold text-[#052E25] mb-4">
              Ticket Tier Performance
            </h3>
            {analytics.tierDistribution.length === 0 ? (
              <p className="text-xs text-[#64766D]">No ticket tiers configured yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E3EBE5] text-[11px] font-bold uppercase tracking-wider text-[#64766D]">
                      <th className="py-2.5 pr-4">Tier</th>
                      <th className="py-2.5 px-3">Price</th>
                      <th className="py-2.5 px-3">Sold / Total</th>
                      <th className="py-2.5 px-3">Checked In</th>
                      <th className="py-2.5 pl-3 text-right">Net Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3EF]">
                    {analytics.tierDistribution.map((tier) => {
                      const pct =
                        tier.totalQuantity > 0
                          ? Math.min(100, Math.round((tier.soldCount / tier.totalQuantity) * 100))
                          : 0;
                      return (
                        <tr key={tier.ticketTypeId}>
                          <td className="py-3 pr-4 font-bold text-[#052E25]">{tier.name}</td>
                          <td className="py-3 px-3 text-[#53665E]">
                            {formatCurrency(tier.price)}
                          </td>
                          <td className="py-3 px-3 min-w-[160px]">
                            <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                              <span>
                                {tier.soldCount} / {tier.totalQuantity}
                              </span>
                              <span className="text-[#087F5B]">{pct}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#E8EFEA] overflow-hidden">
                              <div
                                className="h-full bg-[#087F5B] rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[#53665E] tabular-nums">
                            {tier.checkedInCount}
                          </td>
                          <td className="py-3 pl-3 text-right font-bold text-[#052E25] tabular-nums">
                            {formatCurrency(tier.netRevenue)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-[#E3EBE5] rounded-2xl p-5 shadow-[0_2px_10px_rgba(5,46,37,0.04)]">
              <h3 className="text-sm font-extrabold text-[#052E25] mb-3">
                Daily Sales Trend
              </h3>
              {analytics.salesOverTime.length === 0 ? (
                <p className="text-xs text-[#64766D]">No paid orders recorded yet.</p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {analytics.salesOverTime.map((pt) => (
                    <div
                      key={pt.date}
                      className="flex items-center justify-between text-xs border-b border-[#EEF3EF] pb-2 last:border-b-0"
                    >
                      <span className="font-semibold text-[#102A21]">{pt.date}</span>
                      <span className="text-[#53665E]">{pt.tickets} tickets</span>
                      <span className="font-bold text-[#087F5B] tabular-nums">
                        {formatCurrency(pt.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E3EBE5] rounded-2xl p-5 shadow-[0_2px_10px_rgba(5,46,37,0.04)]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-extrabold text-[#052E25] flex items-center gap-2">
                  <Users size={15} className="text-[#087F5B]" />
                  <span>Waitlist Signups</span>
                </h3>
                <span className="text-xs font-bold text-[#64766D] tabular-nums">
                  {waitlist.length} waiting
                </span>
              </div>
              {waitlist.length === 0 ? (
                <p className="text-xs text-[#64766D]">
                  Waitlist fans for sold-out tiers will appear here automatically.
                </p>
              ) : (
                <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
                  {waitlist.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between text-xs bg-[#FAFCFA] border border-[#EEF3EF] rounded-xl px-3 py-2"
                    >
                      <div>
                        <div className="font-semibold text-[#052E25]">
                          {w.name || w.email}
                        </div>
                        <div className="text-[11px] text-[#64766D]">
                          {w.email} · {w.ticketType?.name || 'Tier'}
                        </div>
                      </div>
                      <div className="text-right text-[11px] text-[#53665E]">
                        {w.notifiedAt ? (
                          <span className="text-[#087F5B] font-semibold">
                            Notified {formatDateTime(w.notifiedAt)}
                          </span>
                        ) : (
                          <span>Joined {formatDateTime(w.createdAt)}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </OrganizerWorkspaceLayout>
  );
}

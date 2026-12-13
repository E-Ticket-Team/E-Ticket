import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Percent, Plus, Tag, ToggleLeft, ToggleRight } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { ApiError } from '@/services/api';
import { eventsService } from '@/services/events.service';
import { promosService } from '@/services/promos.service';
import type { DiscountType, EventItem, PromoCodeRecord } from '@/types/api';
import { formatCurrency, formatDateTime } from '@/utils/format';
import { AlertBanner } from '@/components/AlertBanner';
import { EmptyState } from '@/components/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { OrganizerWorkspaceLayout } from '@/components/dashboard/OrganizerWorkspaceLayout';

export function OrganizerPromosPage() {
  const { showToast } = useToast();

  const [promos, setPromos] = useState<PromoCodeRecord[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [eventId, setEventId] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('20');
  const [maxUses, setMaxUses] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [promoList, eventsPage] = await Promise.all([
        promosService.list(),
        eventsService.list({ mine: true, page: 1, limit: 100 }),
      ]);
      setPromos(promoList);
      setEvents(eventsPage.items);
      if (eventsPage.items.length > 0) {
        setEventId((prev) => prev || eventsPage.items[0].id);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load promo codes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreatePromo(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || !eventId) return;

    const val = Number(discountValue);
    if (Number.isNaN(val) || val <= 0) {
      setError('Discount value must be greater than zero.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const created = await promosService.create({
        code: code.trim().toUpperCase(),
        eventId,
        discountType,
        discountValue: val,
        maxUses: maxUses ? Number(maxUses) : undefined,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });
      setPromos((prev) => [created, ...prev]);
      setCode('');
      setMaxUses('');
      setExpiresAt('');
      showToast(`Promo code ${created.code} created.`, { variant: 'success' });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create promo code.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(promo: PromoCodeRecord) {
    try {
      const updated = await promosService.update(promo.id, {
        isActive: !promo.isActive,
      });
      setPromos((prev) => prev.map((p) => (p.id === promo.id ? updated : p)));
      showToast(
        `${updated.code} ${updated.isActive ? 'activated' : 'paused'}.`,
        { variant: 'success' },
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to update promo code.', {
        variant: 'error',
      });
    }
  }

  return (
    <OrganizerWorkspaceLayout pageTitle="Promo Codes">
      <p className="text-sm text-[#53665E] mb-5">
        Create promotional percentage or fixed-USD discount codes scoped to your events.
      </p>

      {error && (
        <AlertBanner
          variant="error"
          message={error}
          action={
            <button type="button" onClick={loadData} className="btn btn-secondary btn-sm">
              Retry
            </button>
          }
        />
      )}

      <div className="bg-white border border-[#E3EBE5] rounded-2xl p-5 shadow-[0_2px_10px_rgba(5,46,37,0.04)] mb-6">
        <h2 className="text-sm font-extrabold text-[#052E25] flex items-center gap-2 mb-4">
          <Plus size={16} className="text-[#087F5B]" />
          <span>Create Promo Code</span>
        </h2>

        <form onSubmit={handleCreatePromo} className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label htmlFor="promo-code" className="block text-xs font-semibold text-[#53665E] mb-1">
              Code (e.g. EARLY20)
            </label>
            <input
              id="promo-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="EARLY20"
              className="input"
            />
          </div>

          <div>
            <label htmlFor="promo-event" className="block text-xs font-semibold text-[#53665E] mb-1">
              Target Event
            </label>
            <select
              id="promo-event"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="select"
              required
            >
              {events.length === 0 ? (
                <option value="">Create an event first</option>
              ) : (
                events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="promo-type" className="block text-xs font-semibold text-[#53665E] mb-1">
                Discount Type
              </label>
              <select
                id="promo-type"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                className="select"
              >
                <option value="PERCENTAGE">Percent (%)</option>
                <option value="FIXED">Fixed ($)</option>
              </select>
            </div>

            <div>
              <label htmlFor="promo-value" className="block text-xs font-semibold text-[#53665E] mb-1">
                Value
              </label>
              <input
                id="promo-value"
                type="number"
                step="0.01"
                min="0.01"
                max={discountType === 'PERCENTAGE' ? '100' : '10000'}
                required
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="promo-max" className="block text-xs font-semibold text-[#53665E] mb-1">
              Max Redemptions (optional)
            </label>
            <input
              id="promo-max"
              type="number"
              min="1"
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="Unlimited"
              className="input"
            />
          </div>

          <div>
            <label htmlFor="promo-expiry" className="block text-xs font-semibold text-[#53665E] mb-1">
              Expires At (optional)
            </label>
            <input
              id="promo-expiry"
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="input"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving || events.length === 0}
              className="btn btn-primary w-full"
            >
              <Tag size={15} />
              <span>{saving ? 'Creating...' : 'Create Promo Code'}</span>
            </button>
          </div>
        </form>
      </div>

      {loading ? (
        <Skeleton height={220} />
      ) : promos.length === 0 ? (
        <EmptyState
          icon={<Percent size={24} />}
          title="No promo codes yet"
          description="Create your first promo code above to reward early birds or VIP partners."
        />
      ) : (
        <div className="bg-white border border-[#E3EBE5] rounded-2xl shadow-[0_2px_10px_rgba(5,46,37,0.04)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E3EBE5] bg-[#FAFCFA] text-[11px] font-bold uppercase tracking-wider text-[#64766D]">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Discount</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Usage</th>
                  <th className="py-3 px-4">Expires</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3EF]">
                {promos.map((promo) => (
                  <tr key={promo.id} className="hover:bg-[#FAFCFA]">
                    <td className="py-3 px-4 font-mono font-bold text-[#052E25]">
                      {promo.code}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#087F5B]">
                      {promo.discountType === 'PERCENTAGE'
                        ? `${Number(promo.discountValue)}% OFF`
                        : `${formatCurrency(promo.discountValue)} OFF`}
                    </td>
                    <td className="py-3 px-4 text-[#53665E]">
                      {promo.event?.title || 'All Events'}
                    </td>
                    <td className="py-3 px-4 tabular-nums font-semibold">
                      {promo.usedCount} / {promo.maxUses ?? '∞'}
                    </td>
                    <td className="py-3 px-4 text-[#53665E]">
                      {promo.expiresAt ? formatDateTime(promo.expiresAt) : 'No expiry'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(promo)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                          promo.isActive
                            ? 'bg-[#E7F5EE] border-[#087F5B]/30 text-[#087F5B]'
                            : 'bg-[#F6F8F5] border-[#C8D6CD] text-[#64766D]'
                        }`}
                      >
                        {promo.isActive ? <ToggleRight size={14} /> : <ToggleLeft size={14} />}
                        <span>{promo.isActive ? 'Active' : 'Paused'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </OrganizerWorkspaceLayout>
  );
}

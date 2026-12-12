import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { animatePanelEnter } from '../../animations/transitions';
import { useAuth } from '../../hooks/useAuth';
import { usePayWayPlugin } from '../../hooks/usePayWayPlugin';
import { useToast } from '../../contexts/ToastContext';
import { ApiError } from '../../services/api';
import { ordersService } from '../../services/orders.service';
import { paymentsService } from '../../services/payments.service';
import type { OrderSummary, PayWayPrepareResult } from '../../types/api';
import {
  formatBuyerEmail,
  formatBuyerName,
  formatBuyerPhone,
  formatCurrency,
  formatDateTime,
} from '../../utils/format';
import { getGuestOrderToken, saveGuestOrderToken } from '../../utils/guestOrders';
import { AlertBanner } from '../../components/AlertBanner';
import { ConfirmModal } from '../../components/ConfirmModal';
import { StatusBadge } from '../../components/StatusBadge';
import { TicketPassCard } from '../../components/TicketPassCard';
import { PageHeader } from '../../components/common/PageHeader';
import { Skeleton } from '../../components/common/Skeleton';

export type PayWayCheckoutState =
  | 'idle'
  | 'preparing'
  | 'plugin-loading'
  | 'launching'
  | 'pending'
  | 'verifying'
  | 'approved'
  | 'cancelled'
  | 'declined'
  | 'error';

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return '00:00';
  const totalSecs = Math.floor(msRemaining / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function splitInitialNames(fullName: string): { first: string; last: string } {
  const cleaned = fullName.trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { first: parts[0] || '', last: '' };
  }
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

function AbaKhqrMark() {
  return (
    <svg
      width="48"
      height="48"
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 rounded-xl shadow-sm"
    >
      <rect width="48" height="48" rx="11" fill="#055E7C" />
      <path d="M0 32H48V37C48 43.0751 43.0751 48 37 48H11C4.92487 48 0 43.0751 0 37V32Z" fill="#E1232E" />
      <path
        d="M19.86 19.85H18.14L17.6 18.23H14.51L13.99 19.85H12.26L15.1 12H16.99L19.86 19.85ZM25.92 12C27.57 12 28.43 12.71 28.43 13.98C28.43 14.77 28.12 15.31 27.47 15.6C28.31 15.93 28.71 16.54 28.71 17.46C28.71 18.96 27.69 19.85 25.8 19.85H22.17V12H25.92ZM37.93 19.85H36.21L35.67 18.23H32.57L32.05 19.85H30.33L33.16 12H35.06L37.93 19.85ZM23.74 18.43H25.68C26.58 18.43 27 18.13 27 17.41C27 16.65 26.58 16.37 25.67 16.37H23.74V18.43ZM14.94 16.91H17.16L16.05 13.57L14.94 16.91ZM33 16.91H35.22L34.11 13.57L33 16.91ZM23.74 15.03H25.61C26.4 15.03 26.78 14.78 26.78 14.18C26.78 13.57 26.39 13.36 25.6 13.36H23.74V15.03Z"
        fill="white"
      />
      <rect x="38.4" y="10.4" width="1.65" height="3.2" fill="#ED1C24" />
      <path
        d="M35.56 42.36L34.48 42.37L34.21 42.12L33.62 41.57L32.81 40.8H33.89L35.56 42.36ZM15.92 39.84L18.09 37.8H19.15L16.79 39.99L19.26 42.37H18.18L15.92 40.24V42.37H15.02V37.8H15.92V39.84ZM20.8 39.71H23.29V37.8H24.16V42.37H23.29V40.39H20.8V42.37H19.92V37.8H20.8V39.71ZM29.16 37.8C29.58 37.8 29.91 38.11 29.91 38.5V41.88L29.14 41.16V39C29.14 38.73 28.92 38.52 28.63 38.52H26.33C26.04 38.52 25.81 38.73 25.81 39V41.16C25.81 41.43 26.04 41.64 26.33 41.64H28.63L29.4 42.36H25.8C25.38 42.36 25.05 42.04 25.05 41.66V38.5C25.05 38.11 25.38 37.8 25.8 37.8H29.16ZM33.14 37.8C34.47 37.8 35.55 38.82 35.55 40.08H34.79C34.79 39.22 34.04 38.52 33.13 38.52C32.4 38.52 31.76 38.96 31.55 39.61C31.5 39.76 31.47 39.92 31.47 40.08V42.36H31.45C31.04 42.36 30.7 42.04 30.7 41.66V40.08H30.71C30.71 39.45 30.99 38.85 31.48 38.42C31.93 38.02 32.52 37.8 33.14 37.8ZM28.09 39.25C28.26 39.24 28.38 39.35 28.38 39.5V40.93H26.84C26.69 40.93 26.57 40.81 26.57 40.67V39.5C26.57 39.36 26.7 39.25 26.84 39.25H28.09Z"
        fill="white"
      />
    </svg>
  );
}

const STATE_LABELS: Record<PayWayCheckoutState, { label: string; className: string }> = {
  idle: { label: 'Ready to Pay', className: 'badge' },
  preparing: { label: 'Preparing Request...', className: 'badge badge-info' },
  'plugin-loading': { label: 'Loading ABA PayWay...', className: 'badge badge-info' },
  launching: { label: 'Opening PayWay Modal...', className: 'badge badge-info' },
  pending: { label: 'Awaiting Payment', className: 'badge badge-warning' },
  verifying: { label: 'Verifying Status...', className: 'badge badge-info' },
  approved: { label: 'Approved & Issued', className: 'badge badge-success' },
  cancelled: { label: 'Cancelled', className: 'badge badge-warning' },
  declined: { label: 'Declined', className: 'badge badge-danger' },
  error: { label: 'Notice', className: 'badge badge-danger' },
};

function generateIdempotencyKey(orderId?: string): string {
  const unique =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `payway-${orderId ?? 'ord'}-${unique}`;
}

export function CheckoutPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const confirmationRef = useRef<HTMLDivElement | null>(null);

  const queryToken = searchParams.get('token');
  const paywayReturn = searchParams.get('payway_return');
  const paywayCancel = searchParams.get('payway_cancel');
  const queryTranId = searchParams.get('tran_id');
  const guestToken = queryToken || getGuestOrderToken(orderId);

  useEffect(() => {
    if (orderId && queryToken) {
      saveGuestOrderToken(orderId, queryToken);
    }
  }, [orderId, queryToken]);

  const {
    error: pluginError,
    ensureLoaded,
    cleanupContainers,
    launchCheckout,
  } = usePayWayPlugin();

  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [checkoutState, setCheckoutState] = useState<PayWayCheckoutState>('idle');
  const [paywaySession, setPaywaySession] = useState<PayWayPrepareResult | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmingFree, setConfirmingFree] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const contactHydratedRef = useRef(false);

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateIdempotencyKey(orderId),
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const shouldLaunchRef = useRef(false);
  const returnHandledRef = useRef(false);
  const verifyingRef = useRef(false);

  const loadOrder = useCallback(async () => {
    if (!orderId) return null;
    try {
      setLoading(true);
      const data = await ordersService.getById(orderId, guestToken);
      setOrder(data);
      if (data.status === 'PAID') {
        setCheckoutState('approved');
      }
      if (!contactHydratedRef.current) {
        const split = splitInitialNames(formatBuyerName(data));
        setFirstName(data.user?.firstName || split.first);
        setLastName(data.user?.lastName || split.last || 'Buyer');
        const emailVal = formatBuyerEmail(data);
        setBuyerEmail(emailVal === '—' ? '' : emailVal);
        const phoneVal = formatBuyerPhone(data);
        setBuyerPhone(phoneVal === '—' ? '' : phoneVal);
        contactHydratedRef.current = true;
      }
      setError(null);
      return data;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load order.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [orderId, guestToken]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    if (order?.status !== 'PENDING' || !order.expiresAt) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [order?.status, order?.expiresAt]);

  const verifyWithServer = useCallback(
    async (explicitTranId?: string, silent = false) => {
      if (!orderId || verifyingRef.current) return;
      verifyingRef.current = true;
      if (!silent) {
        setCheckoutState('verifying');
        setPayError(null);
      }

      try {
        const result = await paymentsService.verifyPayWayPayment(
          {
            orderId,
            tranId: explicitTranId || paywaySession?.tranId || undefined,
          },
          guestToken,
        );
        setOrder(result.order);

        if (result.verificationStatus === 'APPROVED') {
          cleanupContainers();
          setCheckoutState('approved');
          setPayError(null);
          showToast('ABA PayWay payment approved and QR passes issued!', {
            variant: 'success',
          });
          window.setTimeout(() => animatePanelEnter(confirmationRef.current), 20);
        } else if (result.verificationStatus === 'DECLINED') {
          cleanupContainers();
          setCheckoutState('declined');
          setPayError(result.message);
          setIdempotencyKey(generateIdempotencyKey(orderId));
        } else if (result.verificationStatus === 'CANCELLED') {
          cleanupContainers();
          setCheckoutState('cancelled');
          if (!silent) setPayError(result.message);
          setIdempotencyKey(generateIdempotencyKey(orderId));
        } else {
          setCheckoutState('pending');
        }
      } catch (err) {
        if (!silent) {
          const msg =
            err instanceof ApiError
              ? err.message
              : 'Unable to verify payment status with the server.';
          setPayError(msg);
          setCheckoutState('error');
        }
      } finally {
        verifyingRef.current = false;
      }
    },
    [orderId, paywaySession?.tranId, guestToken, showToast, cleanupContainers],
  );

  useEffect(() => {
    return () => {
      cleanupContainers();
    };
  }, [cleanupContainers]);

  // Explicit click-triggered ABA PayWay launch (never auto-launches on page load or return routes)
  useEffect(() => {
    if (!paywaySession || !shouldLaunchRef.current) return;
    shouldLaunchRef.current = false;

    let cancelled = false;
    async function runPluginLaunch() {
      setCheckoutState('plugin-loading');
      const loaded = await ensureLoaded();
      if (cancelled) return;
      if (!loaded) {
        setCheckoutState('error');
        setPayError(
          pluginError ||
            'Unable to load ABA PayWay Checkout plugin. Check network/CSP settings and try again.',
        );
        return;
      }

      setCheckoutState('launching');
      await new Promise<void>((resolve) => {
        if (typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => resolve());
        } else {
          window.setTimeout(resolve, 0);
        }
      });

      if (cancelled) return;
      const launched = await launchCheckout();
      if (cancelled) return;

      if (launched) {
        setCheckoutState('pending');
      } else {
        setCheckoutState('error');
        setPayError(
          'Unable to open ABA PayWay Checkout modal. You can retry launching below.',
        );
      }
    }

    runPluginLaunch();
    return () => {
      cancelled = true;
    };
  }, [paywaySession, ensureLoaded, launchCheckout, pluginError]);

  // Verify status strictly on backend when returning from PayWay redirect
  useEffect(() => {
    if (!order || returnHandledRef.current) return;
    if (order.status === 'PAID') {
      setCheckoutState('approved');
      return;
    }

    if (paywayReturn === '1') {
      returnHandledRef.current = true;
      verifyWithServer(queryTranId || undefined, false);
      return;
    }

    if (paywayCancel === '1') {
      returnHandledRef.current = true;
      const hasPaywayAttempt =
        Boolean(queryTranId) ||
        Boolean(order.payments?.some((p) => p.provider === 'PAYWAY' && p.tranId));
      if (hasPaywayAttempt) {
        verifyWithServer(queryTranId || undefined, false);
      } else {
        setCheckoutState('cancelled');
      }
    }
  }, [order, paywayReturn, paywayCancel, queryTranId, verifyWithServer]);

  const pollingReservationExpired =
    order?.status === 'EXPIRED' ||
    (order?.status === 'PENDING' &&
      Boolean(order.expiresAt) &&
      new Date(order.expiresAt!).getTime() <= nowMs);

  // Background polling while awaiting ABA PayWay confirmation
  useEffect(() => {
    if (
      checkoutState !== 'pending' ||
      order?.status !== 'PENDING' ||
      pollingReservationExpired
    ) {
      return;
    }
    const latestTranId =
      paywaySession?.tranId ||
      order.payments?.find((p) => p.provider === 'PAYWAY' && p.tranId)?.tranId ||
      undefined;
    if (!latestTranId) return;

    const timer = window.setInterval(() => {
      verifyWithServer(latestTranId, true);
    }, 4000);

    return () => window.clearInterval(timer);
  }, [
    checkoutState,
    order?.status,
    order?.payments,
    pollingReservationExpired,
    paywaySession?.tranId,
    verifyWithServer,
  ]);

  async function handleStartPayWayCheckout() {
    if (!order) return;
    setPayError(null);
    setCheckoutState('preparing');
    shouldLaunchRef.current = true;

    try {
      const prepared = await paymentsService.preparePayWayCheckout(
        {
          orderId: order.id,
          currency: order.currency,
          firstname: firstName.trim() || undefined,
          lastname: lastName.trim() || undefined,
          email: buyerEmail.trim() || undefined,
          phone: buyerPhone.trim() || undefined,
          idempotencyKey,
        },
        guestToken,
      );
      setOrder(prepared.order);
      setPaywaySession(prepared);
      setIdempotencyKey(generateIdempotencyKey(order.id));
    } catch (err) {
      shouldLaunchRef.current = false;
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to prepare ABA PayWay checkout.';
      setPayError(msg);
      setCheckoutState('error');
    }
  }

  async function handleReopenModal() {
    if (!paywaySession) return;
    setPayError(null);
    setCheckoutState('launching');
    const launched = await launchCheckout();
    if (launched) {
      setCheckoutState('pending');
    } else {
      setCheckoutState('error');
      setPayError(pluginError || 'Unable to re-open ABA PayWay modal.');
    }
  }

  async function handleCancelOrder() {
    if (!order) return;
    try {
      setCancelling(true);
      const updated = await ordersService.cancel(
        order.id,
        'Cancelled at checkout',
        guestToken,
      );
      setOrder(updated);
      setConfirmCancel(false);
      setCheckoutState('cancelled');
      showToast('Order cancelled and seats released back to inventory.', {
        variant: 'info',
      });
    } catch (err) {
      setPayError(err instanceof ApiError ? err.message : 'Unable to cancel order.');
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="card card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Skeleton height={30} width="45%" />
        <Skeleton height={160} />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div>
        <Link to="/events" className="btn btn-secondary" style={{ marginBottom: 16 }}>
          <ArrowLeft size={16} />
          <span>Back to Events</span>
        </Link>
        <AlertBanner
          variant="error"
          title="Order Unavailable"
          message={error || 'Order not found.'}
          action={
            <button type="button" onClick={loadOrder} className="btn btn-secondary btn-sm">
              Retry
            </button>
          }
        />
      </div>
    );
  }

  const msRemaining = order.expiresAt
    ? new Date(order.expiresAt).getTime() - nowMs
    : 0;
  const reservationExpired =
    order.status === 'EXPIRED' ||
    (order.status === 'PENDING' && Boolean(order.expiresAt) && msRemaining <= 0);

  const isPaid = order.status === 'PAID' || checkoutState === 'approved';
  const busy =
    checkoutState === 'preparing' ||
    checkoutState === 'plugin-loading' ||
    checkoutState === 'launching' ||
    checkoutState === 'verifying';

  const activeTranId =
    paywaySession?.tranId ||
    queryTranId ||
    order.payments?.find((p) => p.provider === 'PAYWAY' && p.tranId)?.tranId ||
    null;

  const isZeroBalance = Boolean(order) && Number(order!.totalAmount) <= 0;

  async function handleConfirmFreeOrder() {
    if (!order) return;
    try {
      setConfirmingFree(true);
      setPayError(null);
      const updated = await ordersService.confirmFree(order.id, guestToken);
      setOrder(updated);
      setCheckoutState('approved');
      showToast('Free order confirmed and admission tickets issued!', {
        variant: 'success',
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to confirm free reservation.';
      setPayError(msg);
      showToast(msg, { variant: 'error' });
    } finally {
      setConfirmingFree(false);
    }
  }

  const latestPaywayPayment = order.payments?.find(
    (p) => p.provider === 'PAYWAY',
  );

  const stateMeta = STATE_LABELS[isPaid ? 'approved' : checkoutState];

  return (
    <div>
      <PageHeader
        title="Secure Checkout"
        subtitle={`Order Reference: ${order.id} · Attendee: ${formatBuyerName(order)} (${formatBuyerEmail(order)})`}
        actions={
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <StatusBadge
              status={reservationExpired && order.status === 'PENDING' ? 'EXPIRED' : order.status}
            />
            {isAuthenticated ? (
              <Link to="/my-account" className="btn btn-secondary btn-sm">
                My Orders
              </Link>
            ) : (
              <Link to="/events" className="btn btn-secondary btn-sm">
                All Events
              </Link>
            )}
          </div>
        }
      />

      <div className="checkout-stepper">
        <div className="checkout-step done">
          <CheckCircle2 size={16} color="var(--color-primary)" />
          <span>1. Reservation Locked</span>
        </div>
        <div className={`checkout-step ${isPaid ? 'done' : 'active'}`}>
          <CreditCard size={16} color="var(--color-primary)" />
          <span>2. ABA PayWay Verification</span>
        </div>
        <div className={`checkout-step ${isPaid ? 'done' : ''}`}>
          <QrCode size={16} color={isPaid ? 'var(--color-primary)' : 'var(--color-text-muted)'} />
          <span>3. QR Passes Issued</span>
        </div>
      </div>

      {order.status === 'PENDING' && order.expiresAt && !reservationExpired && (
        <div className="alert alert-info">
          <Clock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Seats Reserved — Complete payment within {formatCountdown(msRemaining)}</strong>
            <div style={{ fontSize: '0.86rem' }}>
              Inventory is locked until {formatDateTime(order.expiresAt)}. Unpaid reservations release automatically.
            </div>
          </div>
        </div>
      )}

      {reservationExpired && (
        <AlertBanner
          variant="warning"
          title="Reservation Expired"
          message="Your reservation window elapsed and seats were released. Please select tickets again from the event page."
        />
      )}

      {payError && (
        <AlertBanner
          variant={checkoutState === 'cancelled' ? 'warning' : 'error'}
          title={
            checkoutState === 'declined'
              ? 'Payment Declined'
              : checkoutState === 'cancelled'
                ? 'Checkout Cancelled'
                : 'ABA PayWay Notice'
          }
          message={payError}
        />
      )}

      {isPaid && (
        <div ref={confirmationRef} className="alert alert-success">
          <CheckCircle2 size={20} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Payment Verified &amp; Tickets Issued</strong>
            <div style={{ fontSize: '0.88rem' }}>
              Reference: <span className="code-chip">{order.paymentReference}</span>
              {latestPaywayPayment?.apv ? (
                <>
                  {' '}
                  · APV: <span className="code-chip">{latestPaywayPayment.apv}</span>
                </>
              ) : null}{' '}
              · Paid on {formatDateTime(order.paidAt)}. Your admission passes are ready below.
            </div>
          </div>
        </div>
      )}

      <div className="detail-grid">
        <div className="card card-padded">
          <h2 className="card-title" style={{ marginBottom: 14 }}>
            Order Summary
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {(order.items ?? []).map((item) => (
              <div key={item.id} className="tier-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{item.ticketType.event.title}</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                      {item.ticketType.name} × {item.quantity} ({formatCurrency(item.unitPrice)} each)
                    </div>
                  </div>
                  <strong style={{ color: 'var(--color-primary)' }}>
                    {formatCurrency(item.subtotal)}
                  </strong>
                </div>
              </div>
            ))}
          </div>

          {Number(order.discountAmount ?? 0) > 0 && (
            <div
              style={{
                marginTop: 14,
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.92rem',
                color: '#087F5B',
                fontWeight: 600,
              }}
            >
              <span>Promo Discount</span>
              <span>-{formatCurrency(order.discountAmount ?? 0)}</span>
            </div>
          )}

          <div
            style={{
              marginTop: Number(order.discountAmount ?? 0) > 0 ? 10 : 18,
              paddingTop: 14,
              borderTop: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '1.15rem',
            }}
          >
            <strong>Total Amount</strong>
            <strong style={{ color: 'var(--color-primary)' }}>
              {formatCurrency(order.totalAmount)} {order.currency}
            </strong>
          </div>
        </div>

        <aside className="card card-padded flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E3EBE5]">
            <div className="flex items-center gap-2">
              <CreditCard size={18} color="var(--color-primary)" />
              <h2 className="card-title">Payment</h2>
            </div>
            <span className={stateMeta.className} data-testid="checkout-state-badge">
              {stateMeta.label}
            </span>
          </div>

          {order.status === 'PENDING' && !reservationExpired ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="input-group">
                  <label htmlFor="checkout-firstname" className="input-label">
                    First Name
                  </label>
                  <input
                    id="checkout-firstname"
                    type="text"
                    className="input"
                    value={firstName}
                    disabled={busy}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </div>
                <div className="input-group">
                  <label htmlFor="checkout-lastname" className="input-label">
                    Last Name
                  </label>
                  <input
                    id="checkout-lastname"
                    type="text"
                    className="input"
                    value={lastName}
                    disabled={busy}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>
                <div className="input-group">
                  <label htmlFor="checkout-email" className="input-label">
                    Receipt Email
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    className="input"
                    value={buyerEmail}
                    disabled={busy}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                  />
                </div>
                <div className="input-group">
                  <label htmlFor="checkout-phone" className="input-label">
                    Phone Number
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    className="input"
                    placeholder="+855 12 345 678"
                    value={buyerPhone}
                    disabled={busy}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <span className="text-xs font-semibold text-[#53665E]">
                  {isZeroBalance ? 'Free Confirmation ($0.00 Balance)' : 'Payment Method'}
                </span>

                {isZeroBalance ? (
                  <button
                    type="button"
                    disabled={confirmingFree || cancelling}
                    onClick={handleConfirmFreeOrder}
                    className="btn btn-primary w-full justify-center py-3"
                  >
                    {confirmingFree ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Issuing Tickets...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={16} />
                        <span>Confirm Free Reservation ($0.00)</span>
                      </>
                    )}
                  </button>
                ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartPayWayCheckout}
                  aria-label={`Pay with ABA PayWay (${formatCurrency(order.totalAmount)})`}
                  className="group w-full text-left bg-white hover:bg-[#FAFCFA] border border-[#DCE5E0] hover:border-[#055E7C] rounded-2xl p-3.5 shadow-[0_1px_4px_rgba(5,46,37,0.04)] hover:shadow-[0_6px_16px_rgba(5,94,124,0.10)] transition-all flex items-center justify-between gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#055E7C] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <AbaKhqrMark />
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-bold text-[#0F172A] tracking-tight">
                        {checkoutState === 'preparing'
                          ? 'Preparing Request...'
                          : checkoutState === 'plugin-loading'
                            ? 'Loading PayWay...'
                            : checkoutState === 'launching'
                              ? 'Opening PayWay...'
                              : checkoutState === 'verifying'
                                ? 'Verifying Payment...'
                                : 'ABA KHQR'}
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                        Scan to pay with any banking app or card
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <span className="text-sm font-bold text-[#052E25] group-hover:text-[#055E7C] tabular-nums transition-colors">
                      {formatCurrency(order.totalAmount)}
                    </span>
                    {busy ? (
                      <Loader2 size={17} className="animate-spin text-[#055E7C]" />
                    ) : (
                      <ChevronRight
                        size={18}
                        className="text-[#94A3B8] group-hover:text-[#055E7C] group-hover:translate-x-0.5 transition-all"
                      />
                    )}
                  </div>
                </button>
                )}

                {(checkoutState === 'pending' || activeTranId) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {paywaySession && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm flex-1"
                        disabled={busy}
                        onClick={handleReopenModal}
                      >
                        <CreditCard size={14} />
                        <span>Re-open PayWay</span>
                      </button>
                    )}
                    {activeTranId && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm flex-1"
                        disabled={busy}
                        onClick={() => verifyWithServer(activeTranId, false)}
                      >
                        <RefreshCw size={14} />
                        <span>Verify Status</span>
                      </button>
                    )}
                  </div>
                )}

                {activeTranId && (
                  <p className="text-[11px] text-[#64766D] font-mono pt-0.5">
                    Ref: {activeTranId}
                    {checkoutState === 'pending' && ' · Checking status...'}
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={busy || cancelling || confirmingFree}
                onClick={() => setConfirmCancel(true)}
                className="inline-flex items-center justify-center gap-1.5 self-center text-xs font-semibold text-[#B91C1C] hover:text-[#991B1B] hover:underline py-1 transition disabled:opacity-50 cursor-pointer"
              >
                <XCircle size={14} />
                <span>Cancel Reservation</span>
              </button>
            </>
          ) : isPaid ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {isAuthenticated ? (
                <Link to="/my-tickets" className="btn btn-primary btn-lg">
                  <QrCode size={17} />
                  <span>Open My Ticket Wallet</span>
                </Link>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={() => window.print()}
                >
                  <Printer size={17} />
                  <span>Print / Save QR Passes</span>
                </button>
              )}
              <Link to="/events" className="btn btn-secondary">
                Browse More Events
              </Link>
            </div>
          ) : (
            <Link to="/events" className="btn btn-primary">
              Browse Available Events
            </Link>
          )}
        </aside>
      </div>

      {/* Hidden ABA PayWay hosted checkout plugin form (populated transiently from NestJS signed response) */}
      {paywaySession && (
        <form
          id="aba_merchant_request"
          target="aba_webservice"
          method="POST"
          action={paywaySession.purchaseUrl}
          style={{ display: 'none' }}
        >
          {Object.entries(paywaySession.formFields)
            .filter(([key]) => key !== 'api_key')
            .map(([key, value]) => (
              <input key={key} type="hidden" name={key} value={value} />
            ))}
        </form>
      )}

      {isPaid && order.tickets && order.tickets.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2 className="section-title" style={{ marginBottom: 16 }}>
            Issued Digital QR Passes ({order.tickets.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {order.tickets.map((ticket) => (
              <TicketPassCard key={ticket.id} ticket={ticket} />
            ))}
          </div>
        </section>
      )}

      <ConfirmModal
        open={confirmCancel}
        title="Cancel Reservation"
        message="Are you sure you want to cancel this pending order and release your reserved seats?"
        confirmLabel="Cancel Order"
        busy={cancelling}
        onConfirm={handleCancelOrder}
        onCancel={() => setConfirmCancel(false)}
      />
    </div>
  );
}

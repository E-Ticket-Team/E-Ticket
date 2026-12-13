import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Maximize2,
  MapPin,
  Printer,
  QrCode,
  Send,
  User,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { animatePanelEnter } from '../animations/transitions';
import { AuthContext } from '../contexts/AuthContext';
import { ApiError } from '../services/api';
import { ticketsService } from '../services/tickets.service';
import type { TicketDetail } from '../types/api';
import {
  formatBuyerEmail,
  formatBuyerName,
  formatCurrency,
  formatDateRange,
  formatDateTime,
} from '../utils/format';
import { StatusBadge } from './StatusBadge';

interface TicketPassCardProps {
  ticket: TicketDetail;
  showActions?: boolean;
  allowTransfer?: boolean;
  onTicketUpdated?: (updatedTicket: TicketDetail) => void;
}

export function TicketPassCard({
  ticket,
  showActions = true,
  allowTransfer,
  onTicketUpdated,
}: TicketPassCardProps) {
  const authCtx = useContext(AuthContext);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  const [activeTicket, setActiveTicket] = useState<TicketDetail>(ticket);
  const [copied, setCopied] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSuccess, setTransferSuccess] = useState<string | null>(null);

  useEffect(() => {
    setActiveTicket(ticket);
  }, [ticket]);

  const event = activeTicket.ticketType.event;
  const order = activeTicket.order;
  const hasBuyer = Boolean(order?.user || order?.guestName || order?.guestEmail);
  const qrValue = activeTicket.qrPayload || activeTicket.ticketCode;
  const canTransfer =
    showActions &&
    activeTicket.status === 'VALID' &&
    (allowTransfer ?? Boolean(authCtx?.user || activeTicket.order?.userId));

  function handleDownloadQr() {
    const svgEl = qrContainerRef.current?.querySelector('svg');
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeTicket.ticketCode}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function handleDownloadPassPng() {
    const svgEl = qrContainerRef.current?.querySelector('svg');
    if (!svgEl) return;

    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 440;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const serializer = new XMLSerializer();
    const svgData = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    const img = new Image();

    img.onload = () => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#052E25';
      ctx.fillRect(0, 0, canvas.width, 78);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('UNIVERSAL E-TICKET · OFFICIAL ENTRY PASS', 34, 48);

      ctx.fillStyle = '#087F5B';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(activeTicket.ticketType.name.toUpperCase(), 34, 122);

      ctx.fillStyle = '#052E25';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(event.title.slice(0, 42), 34, 168);

      ctx.fillStyle = '#3B5248';
      ctx.font = '18px sans-serif';
      ctx.fillText(`Venue: ${event.venue}`, 34, 214);
      ctx.fillText(`Schedule: ${formatDateRange(event.startDate, event.endDate)}`, 34, 248);

      if (hasBuyer) {
        ctx.fillText(`Holder: ${formatBuyerName(order)}`, 34, 284);
      }
      if (activeTicket.transferredToEmail) {
        ctx.fillText(`Transferred To: ${activeTicket.transferredToEmail}`, 34, 318);
      }

      ctx.fillStyle = '#E7F5EE';
      ctx.fillRect(34, 348, 320, 48);
      ctx.fillStyle = '#052E25';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(activeTicket.ticketCode, 50, 379);

      ctx.strokeStyle = '#C8D6CD';
      ctx.lineWidth = 2;
      ctx.strokeRect(666, 114, 248, 248);
      ctx.drawImage(img, 680, 128, 220, 220);

      URL.revokeObjectURL(svgUrl);
      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `${activeTicket.ticketCode}-pass.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    };

    img.onerror = () => URL.revokeObjectURL(svgUrl);
    img.src = svgUrl;
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(activeTicket.ticketCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored cleanly
    }
  }

  function openPassModal() {
    setModalOpen(true);
    window.setTimeout(() => animatePanelEnter(modalPanelRef.current), 10);
  }

  async function handleTransferSubmit(e: FormEvent) {
    e.preventDefault();
    if (!recipientEmail.trim()) return;

    try {
      setTransferBusy(true);
      setTransferError(null);
      const res = await ticketsService.transfer(activeTicket.id, {
        recipientEmail: recipientEmail.trim(),
        recipientName: recipientName.trim() || undefined,
      });
      setActiveTicket(res.ticket);
      setTransferSuccess(res.message);
      setTransferOpen(false);
      setRecipientEmail('');
      setRecipientName('');
      onTicketUpdated?.(res.ticket);
    } catch (err) {
      setTransferError(
        err instanceof ApiError ? err.message : 'Unable to transfer ticket.',
      );
    } finally {
      setTransferBusy(false);
    }
  }

  return (
    <>
      <div className="ticket-pass">
        <div className="ticket-pass-main">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}
          >
            <span className="badge badge-info">{activeTicket.ticketType.name}</span>
            <StatusBadge status={activeTicket.status} />
          </div>

          {transferSuccess && (
            <div
              role="status"
              style={{
                marginBottom: 12,
                padding: '8px 12px',
                borderRadius: 10,
                background: '#E7F5EE',
                color: '#052E25',
                fontSize: '0.82rem',
                fontWeight: 600,
              }}
            >
              {transferSuccess}
            </div>
          )}

          <h2 style={{ fontSize: 'clamp(1.25rem, 2vw, 1.55rem)', fontWeight: 800, marginBottom: 12 }}>
            {event.title}
          </h2>

          <div className="event-meta" style={{ marginBottom: 20 }}>
            <div className="event-meta-row">
              <Calendar size={16} color="var(--color-primary)" />
              <span>{formatDateRange(event.startDate, event.endDate)} (ICT)</span>
            </div>
            <div className="event-meta-row">
              <MapPin size={16} color="var(--color-primary)" />
              <span>
                {event.venue}
                {event.location ? ` · ${event.location}` : ''}
              </span>
            </div>
            {hasBuyer && (
              <div className="event-meta-row">
                <User size={16} color="var(--color-primary)" />
                <span>
                  {formatBuyerName(order)} ({formatBuyerEmail(order)})
                </span>
              </div>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 14,
              paddingTop: 16,
              borderTop: '1px solid var(--color-border)',
            }}
          >
            <div>
              <div className="meta-caption">Tier Price</div>
              <div style={{ fontWeight: 700, fontSize: '1rem', marginTop: 2 }}>
                {formatCurrency(ticket.ticketType.price)}
              </div>
            </div>

            <div>
              <div className="meta-caption">Payment Reference</div>
              <div style={{ fontWeight: 700, fontSize: '0.92rem', marginTop: 2 }}>
                {ticket.order?.paymentReference || 'Verified'}
              </div>
            </div>

            <div>
              <div className="meta-caption">Issued At</div>
              <div style={{ fontSize: '0.88rem', marginTop: 2 }}>
                {formatDateTime(ticket.createdAt)}
              </div>
            </div>

            <div>
              <div className="meta-caption">Checked In At</div>
              <div style={{ fontSize: '0.88rem', marginTop: 2 }}>
                {ticket.usedAt ? formatDateTime(ticket.usedAt) : 'Not checked in yet'}
              </div>
            </div>
          </div>

          {showActions && (
            <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 22 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={openPassModal}>
                <Maximize2 size={14} />
                <span>View Pass</span>
              </button>
              <Link to={`/events/${event.id}`} className="btn btn-secondary btn-sm">
                View Event
              </Link>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadQr}>
                <Download size={14} />
                <span>Download QR</span>
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadPassPng}>
                <ImageIcon size={14} />
                <span>Download Pass (PNG)</span>
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                <Printer size={14} />
                <span>Print</span>
              </button>
              {canTransfer && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setTransferError(null);
                    setTransferOpen(true);
                  }}
                >
                  <Send size={14} />
                  <span>Transfer</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="ticket-pass-stub">
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.76rem',
              fontWeight: 700,
              letterSpacing: '0.06em',
              color: 'var(--color-forest)',
            }}
          >
            <QrCode size={15} color="var(--color-primary)" />
            <span>DIGITAL ENTRY PASS</span>
          </div>

          <div className="qr-frame" ref={qrContainerRef}>
            <QRCodeSVG
              value={qrValue}
              size={156}
              bgColor="#ffffff"
              fgColor="#052E25"
              level="M"
            />
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className="code-chip">{activeTicket.ticketCode}</span>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              style={{ width: 30, height: 30 }}
              aria-label="Copy ticket code"
              onClick={handleCopyCode}
            >
              {copied ? <Check size={14} color="var(--color-primary)" /> : <Copy size={14} />}
            </button>
          </div>

          <p style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', maxWidth: 220 }}>
            {activeTicket.transferredToEmail
              ? `Transferred to ${activeTicket.transferredToEmail}.`
              : activeTicket.status === 'VALID'
                ? 'Present this QR code at the venue gate for single-entry verification.'
                : activeTicket.status === 'USED'
                  ? 'This pass has already been redeemed for entry.'
                  : 'This pass has been cancelled and is no longer valid.'}
          </p>
        </div>
      </div>

      {modalOpen && (
        <div
          className="modal-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Full screen digital ticket pass"
          onClick={() => setModalOpen(false)}
        >
          <div
            ref={modalPanelRef}
            className="modal-panel"
            style={{ textAlign: 'center', maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <StatusBadge status={activeTicket.status} />
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label="Close ticket modal"
                onClick={() => setModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <h3 className="card-title" style={{ marginBottom: 4 }}>
              {event.title}
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', marginBottom: 18 }}>
              {activeTicket.ticketType.name} · {event.venue}
            </p>

            <div className="qr-frame" style={{ marginBottom: 16 }}>
              <QRCodeSVG
                value={qrValue}
                size={220}
                bgColor="#ffffff"
                fgColor="#052E25"
                level="M"
              />
            </div>

            <div style={{ marginBottom: 18 }}>
              <span className="code-chip">{activeTicket.ticketCode}</span>
            </div>

            <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={() => setModalOpen(false)}>
              Done
            </button>
          </div>
        </div>
      )}

      {transferOpen && (
        <div
          className="modal-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Transfer digital ticket"
          onClick={() => !transferBusy && setTransferOpen(false)}
        >
          <div
            className="modal-panel"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 className="card-title">Transfer Ticket Pass</h3>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label="Close transfer modal"
                onClick={() => !transferBusy && setTransferOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)', marginBottom: 14 }}>
              Sending <strong>{event.title}</strong> ({activeTicket.ticketType.name}) rotates the QR code immediately and revokes the previous code.
            </p>

            {transferError && (
              <div
                role="alert"
                style={{
                  marginBottom: 12,
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: '#FEF2F2',
                  color: '#991B1B',
                  fontSize: '0.82rem',
                }}
              >
                {transferError}
              </div>
            )}

            <form onSubmit={handleTransferSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label htmlFor={`transfer-email-${activeTicket.id}`} style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 4 }}>
                  Recipient Email
                </label>
                <input
                  id={`transfer-email-${activeTicket.id}`}
                  type="email"
                  required
                  className="input"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="friend@example.com"
                />
              </div>

              <div>
                <label htmlFor={`transfer-name-${activeTicket.id}`} style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 4 }}>
                  Recipient Name (optional)
                </label>
                <input
                  id={`transfer-name-${activeTicket.id}`}
                  type="text"
                  className="input"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Sokha Chan"
                />
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1 }}
                  disabled={transferBusy}
                  onClick={() => setTransferOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={transferBusy}
                >
                  {transferBusy ? 'Transferring...' : 'Send Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

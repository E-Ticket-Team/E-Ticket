import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { SmtpConfig } from '../../config/configuration';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly transporter: Transporter | null = null;
  private readonly fromAddress: string;
  private readonly frontendUrl: string;
  private readonly nodeEnv: string;

  constructor(private readonly configService: ConfigService) {
    const smtp = this.configService.get<SmtpConfig>('smtp');
    this.fromAddress =
      smtp?.from || 'Universal E-Ticket <noreply@eticket.com.kh>';
    this.frontendUrl = (
      this.configService.get<string>('frontendUrl') || 'http://localhost:3000'
    )
      .trim()
      .replace(/\/+$/, '');
    this.nodeEnv =
      this.configService.get<string>('nodeEnv') || 'development';

    if (smtp?.host) {
      this.transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port || 587,
        secure: smtp.port === 465,
        auth:
          smtp.user && smtp.pass
            ? { user: smtp.user, pass: smtp.pass }
            : undefined,
      });
    }
  }

  private async dispatchEmail(payload: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<void> {
    const recipient = payload.to?.trim();
    if (!recipient) return;

    if (!this.transporter) {
      if (this.nodeEnv !== 'test') {
        this.logger.log(
          `[Email Preview — SMTP_HOST unset] to=${recipient} subject="${payload.subject}"`,
        );
      }
      return;
    }

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: recipient,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      });
    } catch (err) {
      this.logger.warn(
        `Failed to send email to ${recipient}: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
    }
  }

  async sendOrderPaidEmail(params: {
    orderId: string;
    recipientEmail: string;
    buyerName?: string | null;
    totalAmount: string;
    currency: string;
    ticketCodes: string[];
    eventTitle: string;
    guestToken?: string | null;
  }): Promise<void> {
    const ticketUrl = params.guestToken
      ? `${this.frontendUrl}/checkout/${params.orderId}?token=${encodeURIComponent(params.guestToken)}`
      : `${this.frontendUrl}/my-tickets`;

    const safeName = escapeHtml(params.buyerName || 'Ticket Buyer');
    const safeTitle = escapeHtml(params.eventTitle);
    const codesText = params.ticketCodes.join(', ');

    await this.dispatchEmail({
      to: params.recipientEmail,
      subject: `Your E-Tickets for ${params.eventTitle} (${params.ticketCodes.length} pass${params.ticketCodes.length === 1 ? '' : 'es'})`,
      text: `Hi ${params.buyerName || 'there'},\n\nYour order ${params.orderId} for ${params.eventTitle} is confirmed (${params.totalAmount} ${params.currency}).\nPass codes: ${codesText}\nView your passes: ${ticketUrl}\n`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#102A21">
          <div style="background:#052E25;color:#fff;padding:20px 24px;border-radius:12px 12px 0 0">
            <strong>Universal E-Ticket</strong> · Digital Pass Confirmation
          </div>
          <div style="border:1px solid #E3EBE5;border-top:none;padding:24px;border-radius:0 0 12px 12px">
            <p>Hi ${safeName},</p>
            <p>Your payment of <strong>${escapeHtml(params.totalAmount)} ${escapeHtml(params.currency)}</strong> for <strong>${safeTitle}</strong> is confirmed.</p>
            <p><strong>Issued Pass Codes:</strong> ${escapeHtml(codesText)}</p>
            <p><a href="${escapeHtml(ticketUrl)}" style="display:inline-block;background:#087F5B;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700">Open Digital Passes</a></p>
          </div>
        </div>`,
    });
  }

  async sendOrderRefundedEmail(params: {
    orderId: string;
    recipientEmail: string;
    buyerName?: string | null;
    totalAmount: string;
    currency: string;
    reason?: string | null;
  }): Promise<void> {
    await this.dispatchEmail({
      to: params.recipientEmail,
      subject: `Order ${params.orderId.slice(0, 8)} Refunded`,
      text: `Hi ${params.buyerName || 'there'},\n\nOrder ${params.orderId} (${params.totalAmount} ${params.currency}) has been refunded (${params.reason || 'Cancelled'}). All passes in this order are invalidated.\n`,
      html: `<p>Hi ${escapeHtml(params.buyerName || 'there')},</p><p>Your order <code>${escapeHtml(params.orderId)}</code> (${escapeHtml(params.totalAmount)} ${escapeHtml(params.currency)}) has been refunded. All attached passes are now inactive.</p>`,
    });
  }

  async sendTicketTransferredEmail(params: {
    recipientEmail: string;
    recipientName?: string | null;
    ticketCode: string;
    eventTitle: string;
    senderLabel: string;
  }): Promise<void> {
    const lookupUrl = `${this.frontendUrl}/my-tickets`;
    await this.dispatchEmail({
      to: params.recipientEmail,
      subject: `You received a transferred ticket for ${params.eventTitle}`,
      text: `Hi ${params.recipientName || 'there'},\n\n${params.senderLabel} transferred a ticket for ${params.eventTitle} to you.\nNew Pass Code: ${params.ticketCode}\nView in your wallet: ${lookupUrl}\n`,
      html: `<p>Hi ${escapeHtml(params.recipientName || 'there')},</p><p><strong>${escapeHtml(params.senderLabel)}</strong> transferred a pass for <strong>${escapeHtml(params.eventTitle)}</strong> to your email.</p><p>New Ticket Code: <code>${escapeHtml(params.ticketCode)}</code></p><p><a href="${escapeHtml(lookupUrl)}">Open My Ticket Wallet</a></p>`,
    });
  }

  async sendWaitlistAvailableEmail(params: {
    recipientEmail: string;
    recipientName?: string | null;
    eventId: string;
    eventTitle: string;
    tierName: string;
  }): Promise<void> {
    const eventUrl = `${this.frontendUrl}/events/${params.eventId}`;
    await this.dispatchEmail({
      to: params.recipientEmail,
      subject: `Tickets available again: ${params.eventTitle}`,
      text: `Hi ${params.recipientName || 'there'},\n\nSpots just opened up in "${params.tierName}" for ${params.eventTitle}! Reserve now: ${eventUrl}\n`,
      html: `<p>Hi ${escapeHtml(params.recipientName || 'there')},</p><p>Tickets just opened up in <strong>${escapeHtml(params.tierName)}</strong> for <strong>${escapeHtml(params.eventTitle)}</strong>.</p><p><a href="${escapeHtml(eventUrl)}">Reserve Tickets Now</a></p>`,
    });
  }
}

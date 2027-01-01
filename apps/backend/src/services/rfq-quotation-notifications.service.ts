import { NotificationModel } from '@jd/database';
import type { AppEnv } from '../config/env.js';
import { safeErrorMessage } from '../config/logger.js';
import type { EmailService } from './email.service.js';

interface DispatchParams {
  recipientUserId?: string | null;
  recipientEmail?: string | null;
  eventType: string;
  subject: string;
  html: string;
  text: string;
  payload?: Record<string, unknown>;
}

export class RfqQuotationNotificationsService {
  constructor(
    private readonly env: AppEnv,
    private readonly emailService: EmailService,
  ) {}

  private async dispatch(input: DispatchParams): Promise<void> {
    let deliveryStatus: 'sent' | 'failed' = 'sent';
    let providerMessageId: string | null = null;
    let errorMessage: string | null = null;

    if (input.recipientEmail) {
      try {
        const res = await this.emailService.send({
          to: input.recipientEmail,
          subject: input.subject,
          html: input.html,
          text: input.text,
        });
        providerMessageId = res.messageId ?? null;
      } catch (err) {
        deliveryStatus = 'failed';
        errorMessage = safeErrorMessage(err);
      }

      await NotificationModel.create({
        recipientUserId: input.recipientUserId ?? null,
        recipientEmail: input.recipientEmail,
        eventType: input.eventType,
        channel: 'email',
        subject: input.subject,
        payload: input.payload ?? {},
        deliveryStatus,
        providerMessageId,
        errorMessage,
      });
    }

    if (input.recipientUserId) {
      await NotificationModel.create({
        recipientUserId: input.recipientUserId,
        recipientEmail: input.recipientEmail ?? null,
        eventType: input.eventType,
        channel: 'in_app',
        subject: input.subject,
        payload: input.payload ?? {},
        deliveryStatus: 'sent',
      });
    }
  }

  async notifyRfqCreated(params: {
    rfqId: string;
    rfqNumber: string;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserId?: string | null;
    destinationCountry: string;
    destinationPort: string;
    itemsSummary: string;
  }): Promise<void> {
    const adminSubject = `[${params.rfqNumber}] New Export RFQ — ${params.buyerCompany} (${params.destinationCountry})`;
    const adminText = [
      `A new Request for Quotation has been logged.`,
      `RFQ Number: ${params.rfqNumber}`,
      `Buyer: ${params.buyerCompany} (${params.buyerEmail})`,
      `Destination: ${params.destinationPort}, ${params.destinationCountry}`,
      `Items: ${params.itemsSummary}`,
    ].join('\n');

    await this.dispatch({
      recipientEmail: this.env.ADMIN_NOTIFICATION_EMAIL,
      eventType: 'new_rfq_admin',
      subject: adminSubject,
      text: adminText,
      html: `<p>${adminText.replace(/\n/g, '<br/>')}</p>`,
      payload: { rfqId: params.rfqId, rfqNumber: params.rfqNumber, buyerId: params.buyerId },
    });

    const buyerSubject = `RFQ Received [${params.rfqNumber}] — JD Enterprises`;
    const buyerText = [
      `Dear ${params.buyerCompany},`,
      ``,
      `We have received your Request for Quotation (${params.rfqNumber}) for ${params.itemsSummary} (${params.destinationPort}, ${params.destinationCountry}).`,
      `Our export pricing desk will prepare and send a formal quotation shortly.`,
      ``,
      `Regards,`,
      `JD Enterprises — Bhopal, India`,
    ].join('\n');

    await this.dispatch({
      recipientUserId: params.buyerUserId ?? null,
      recipientEmail: params.buyerEmail,
      eventType: 'rfq_acknowledgement',
      subject: buyerSubject,
      text: buyerText,
      html: `<p>${buyerText.replace(/\n/g, '<br/>')}</p>`,
      payload: { rfqId: params.rfqId, rfqNumber: params.rfqNumber, buyerId: params.buyerId },
    });
  }

  async notifyQuotationDispatched(params: {
    quotationId: string;
    quoteNumber: string;
    revisionNumber: number;
    isRevision: boolean;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserIds: Array<{ id: string; email: string }>;
    totalDisplay: string;
    incoterm: string;
    validUntilIso: string;
    messageToBuyer?: string;
  }): Promise<void> {
    const eventType = params.isRevision ? 'quotation_revision' : 'quotation_sent';
    const subject = params.isRevision
      ? `Revised Quotation ${params.quoteNumber} (Rev ${params.revisionNumber}) — JD Enterprises`
      : `Official Export Quotation ${params.quoteNumber} — JD Enterprises`;

    const text = [
      `Dear ${params.buyerCompany},`,
      ``,
      params.isRevision
        ? `JD Enterprises has issued Revision #${params.revisionNumber} of quotation ${params.quoteNumber}.`
        : `Please find our commercial quotation ${params.quoteNumber} ready in your JD Enterprises Buyer Portal.`,
      `Total Offer Value: ${params.totalDisplay} (${params.incoterm})`,
      `Valid Until: ${params.validUntilIso.slice(0, 10)}`,
      params.messageToBuyer ? `Note: ${params.messageToBuyer}` : '',
      ``,
      `Review, download PDF, request clarification, accept, or reject in Buyer Portal: ${this.env.NEXT_PUBLIC_PORTAL_URL}/quotations/${params.quotationId}`,
    ]
      .filter(Boolean)
      .join('\n');

    const sentEmails = new Set<string>();
    const targets: Array<{ id?: string | null; email: string }> = [
      { id: params.buyerUserIds[0]?.id ?? null, email: params.buyerEmail },
    ];
    for (const u of params.buyerUserIds) {
      if (!sentEmails.has(u.email.toLowerCase())) {
        targets.push({ id: u.id, email: u.email });
      }
    }

    for (const target of targets) {
      const lower = target.email.toLowerCase();
      if (sentEmails.has(lower)) continue;
      sentEmails.add(lower);
      await this.dispatch({
        recipientUserId: target.id ?? null,
        recipientEmail: target.email,
        eventType,
        subject,
        text,
        html: `<p>${text.replace(/\n/g, '<br/>')}</p>`,
        payload: {
          quotationId: params.quotationId,
          quoteNumber: params.quoteNumber,
          revisionNumber: params.revisionNumber,
          buyerId: params.buyerId,
        },
      });
    }
  }

  async notifyBuyerResponse(params: {
    quotationId: string;
    quoteNumber: string;
    revisionNumber: number;
    buyerId: string;
    buyerCompany: string;
    action: 'accepted' | 'rejected' | 'clarification_requested';
    respondedByName: string;
    respondedByEmail: string;
    respondedAtIso: string;
    note?: string;
    ownerEmail?: string | null;
    ownerUserId?: string | null;
  }): Promise<void> {
    const labelMap = {
      accepted: {
        eventType: 'quotation_accepted',
        title: `Buyer ACCEPTED Quotation ${params.quoteNumber}`,
      },
      rejected: {
        eventType: 'quotation_rejected',
        title: `Buyer REJECTED Quotation ${params.quoteNumber}`,
      },
      clarification_requested: {
        eventType: 'quotation_clarification',
        title: `Clarification Requested on Quotation ${params.quoteNumber}`,
      },
    } as const;

    const cfg = labelMap[params.action];
    const subject = `[${params.quoteNumber}] ${cfg.title} — ${params.buyerCompany}`;
    const text = [
      cfg.title,
      `Revision: #${params.revisionNumber}`,
      `Buyer Company: ${params.buyerCompany}`,
      `Responded By: ${params.respondedByName} (${params.respondedByEmail})`,
      `Timestamp (UTC): ${params.respondedAtIso}`,
      params.note ? `Details / Reason: ${params.note}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    await this.dispatch({
      recipientEmail: this.env.ADMIN_NOTIFICATION_EMAIL,
      eventType: cfg.eventType,
      subject,
      text,
      html: `<p>${text.replace(/\n/g, '<br/>')}</p>`,
      payload: {
        quotationId: params.quotationId,
        quoteNumber: params.quoteNumber,
        buyerId: params.buyerId,
        action: params.action,
      },
    });

    if (
      params.ownerEmail &&
      params.ownerEmail.toLowerCase() !== this.env.ADMIN_NOTIFICATION_EMAIL.toLowerCase()
    ) {
      await this.dispatch({
        recipientUserId: params.ownerUserId ?? null,
        recipientEmail: params.ownerEmail,
        eventType: cfg.eventType,
        subject,
        text,
        html: `<p>${text.replace(/\n/g, '<br/>')}</p>`,
        payload: {
          quotationId: params.quotationId,
          quoteNumber: params.quoteNumber,
          buyerId: params.buyerId,
          action: params.action,
        },
      });
    }
  }

  async notifyExpiryReminder(params: {
    quotationId: string;
    quoteNumber: string;
    revisionNumber: number;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserId?: string | null;
    validUntilIso: string;
    totalDisplay: string;
  }): Promise<void> {
    const subject = `Reminder: Quotation ${params.quoteNumber} Valid Until ${params.validUntilIso.slice(0, 10)}`;
    const text = [
      `Dear ${params.buyerCompany},`,
      ``,
      `This is a courtesy reminder that Quotation ${params.quoteNumber} (Rev #${params.revisionNumber}, ${params.totalDisplay}) remains valid until ${params.validUntilIso.slice(0, 10)}.`,
      `Please respond via your JD Enterprises Buyer Portal or contact our trade desk (${this.env.ADMIN_NOTIFICATION_EMAIL}) for updates or revisions.`,
    ].join('\n');

    await this.dispatch({
      recipientUserId: params.buyerUserId ?? null,
      recipientEmail: params.buyerEmail,
      eventType: 'quotation_expiry_reminder',
      subject,
      text,
      html: `<p>${text.replace(/\n/g, '<br/>')}</p>`,
      payload: {
        quotationId: params.quotationId,
        quoteNumber: params.quoteNumber,
        buyerId: params.buyerId,
      },
    });

    await this.dispatch({
      recipientEmail: this.env.ADMIN_NOTIFICATION_EMAIL,
      eventType: 'quotation_expiry_reminder',
      subject: `[Internal Copy] ${subject} — ${params.buyerCompany}`,
      text,
      html: `<p>${text.replace(/\n/g, '<br/>')}</p>`,
      payload: {
        quotationId: params.quotationId,
        quoteNumber: params.quoteNumber,
        buyerId: params.buyerId,
      },
    });
  }
}

import { ORDER_STATUS_LABELS, type OrderStatus } from '@jd/shared';
import { NotificationModel } from '@jd/database';
import type { AppEnv } from '../config/env.js';
import { safeErrorMessage } from '../config/logger.js';
import type { EmailService } from './email.service.js';

interface OrderDispatchParams {
  recipientUserId?: string | null;
  recipientEmail?: string | null;
  eventType: string;
  subject: string;
  html: string;
  text: string;
  payload?: Record<string, unknown>;
}

export class OrderNotificationsService {
  constructor(
    private readonly env: AppEnv,
    private readonly emailService: EmailService,
  ) {}

  private async dispatch(input: OrderDispatchParams): Promise<void> {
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

  private async notifyBuyerAndAdmin(params: {
    eventType: string;
    orderId: string;
    orderNumber: string;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserIds: Array<{ id: string; email: string }>;
    adminSubject: string;
    buyerSubject: string;
    bodyLines: string[];
    extraPayload?: Record<string, unknown>;
  }): Promise<void> {
    const bodyText = params.bodyLines.join('\n');
    const htmlBody = `<p>${bodyText.replace(/\n/g, '<br/>')}</p>`;
    const basePayload = {
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      buyerId: params.buyerId,
      ...params.extraPayload,
    };

    await this.dispatch({
      recipientEmail: this.env.ADMIN_NOTIFICATION_EMAIL,
      eventType: params.eventType,
      subject: params.adminSubject,
      text: bodyText,
      html: htmlBody,
      payload: basePayload,
    });

    const sent = new Set<string>();
    const targets: Array<{ id?: string | null; email: string }> = [
      { id: params.buyerUserIds[0]?.id ?? null, email: params.buyerEmail },
    ];
    for (const u of params.buyerUserIds) {
      targets.push({ id: u.id, email: u.email });
    }

    for (const t of targets) {
      const lower = t.email.toLowerCase();
      if (sent.has(lower)) continue;
      sent.add(lower);
      await this.dispatch({
        recipientUserId: t.id ?? null,
        recipientEmail: t.email,
        eventType: params.eventType,
        subject: params.buyerSubject,
        text: bodyText,
        html: htmlBody,
        payload: basePayload,
      });
    }
  }

  async notifyOrderCreated(params: {
    orderId: string;
    orderNumber: string;
    orderStatus: OrderStatus;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserIds: Array<{ id: string; email: string }>;
    totalDisplay: string;
    incoterm: string;
    destination: string;
    quoteNumber?: string | null;
  }): Promise<void> {
    const portalUrl = `${this.env.NEXT_PUBLIC_PORTAL_URL.replace(/\/+$/, '')}/orders/${params.orderId}`;
    const baseLines = [
      `Order Number: ${params.orderNumber}`,
      `Buyer: ${params.buyerCompany}`,
      params.quoteNumber ? `Quotation Reference: ${params.quoteNumber}` : null,
      `Order Value: ${params.totalDisplay} (${params.incoterm})`,
      `Destination: ${params.destination}`,
      `Status: ${ORDER_STATUS_LABELS[params.orderStatus] ?? params.orderStatus}`,
      params.orderStatus !== 'draft' ? `Buyer Portal: ${portalUrl}` : null,
    ].filter((l): l is string => Boolean(l));

    if (params.orderStatus === 'draft') {
      // Internal draft notification ONLY — never email draft orders to buyers
      await this.dispatch({
        recipientEmail: this.env.ADMIN_NOTIFICATION_EMAIL,
        eventType: 'order_created',
        subject: `[${params.orderNumber}] Draft Order Created — ${params.buyerCompany}`,
        text: baseLines.join('\n'),
        html: `<p>${baseLines.join('<br/>')}</p>`,
        payload: { orderId: params.orderId, orderNumber: params.orderNumber, buyerId: params.buyerId },
      });
      return;
    }

    await this.notifyBuyerAndAdmin({
      eventType: 'order_created',
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      buyerId: params.buyerId,
      buyerCompany: params.buyerCompany,
      buyerEmail: params.buyerEmail,
      buyerUserIds: params.buyerUserIds,
      adminSubject: `[${params.orderNumber}] Export Order Created — ${params.buyerCompany}`,
      buyerSubject: `Export Order ${params.orderNumber} Created — JD Enterprises`,
      bodyLines: [`Dear ${params.buyerCompany},`, '', ...baseLines],
    });

    if (params.orderStatus === 'confirmed') {
      await this.notifyOrderStatusChange({
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        newStatus: 'confirmed',
        buyerId: params.buyerId,
        buyerCompany: params.buyerCompany,
        buyerEmail: params.buyerEmail,
        buyerUserIds: params.buyerUserIds,
        totalDisplay: params.totalDisplay,
        note: 'Order confirmed and commercial snapshot locked.',
        suppressGenericStatusEvent: true,
      });
    }
  }

  async notifyOrderStatusChange(params: {
    orderId: string;
    orderNumber: string;
    newStatus: OrderStatus;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserIds: Array<{ id: string; email: string }>;
    totalDisplay: string;
    note?: string;
    suppressGenericStatusEvent?: boolean;
  }): Promise<void> {
    if (params.newStatus === 'draft') return;

    const statusLabel = ORDER_STATUS_LABELS[params.newStatus] ?? params.newStatus;
    const portalUrl = `${this.env.NEXT_PUBLIC_PORTAL_URL.replace(/\/+$/, '')}/orders/${params.orderId}`;
    const lines = [
      `Order Number: ${params.orderNumber}`,
      `Buyer: ${params.buyerCompany}`,
      `Current Status: ${statusLabel}`,
      `Total Value: ${params.totalDisplay}`,
      params.note ? `Note: ${params.note}` : null,
      `View Order Progress: ${portalUrl}`,
    ].filter((l): l is string => Boolean(l));

    if (!params.suppressGenericStatusEvent) {
      await this.notifyBuyerAndAdmin({
        eventType: 'order_status_updated',
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        buyerId: params.buyerId,
        buyerCompany: params.buyerCompany,
        buyerEmail: params.buyerEmail,
        buyerUserIds: params.buyerUserIds,
        adminSubject: `[${params.orderNumber}] Order Status: ${statusLabel}`,
        buyerSubject: `Order ${params.orderNumber} Status Update: ${statusLabel} — JD Enterprises`,
        bodyLines: lines,
        extraPayload: { orderStatus: params.newStatus },
      });
    }

    const milestoneMap: Partial<Record<OrderStatus, { eventType: string; title: string }>> = {
      confirmed: { eventType: 'order_confirmed', title: 'Order Confirmed' },
      on_hold: { eventType: 'order_on_hold', title: 'Order Placed on Hold' },
      completed: { eventType: 'order_completed', title: 'Order Completed' },
      cancelled: { eventType: 'order_cancelled', title: 'Order Cancelled' },
    };

    const special = milestoneMap[params.newStatus];
    if (special) {
      await this.notifyBuyerAndAdmin({
        eventType: special.eventType,
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        buyerId: params.buyerId,
        buyerCompany: params.buyerCompany,
        buyerEmail: params.buyerEmail,
        buyerUserIds: params.buyerUserIds,
        adminSubject: `[${params.orderNumber}] ${special.title} — ${params.buyerCompany}`,
        buyerSubject: `${special.title} [${params.orderNumber}] — JD Enterprises`,
        bodyLines: lines,
        extraPayload: { orderStatus: params.newStatus },
      });
    }
  }

  async notifyPaymentReceived(params: {
    orderId: string;
    orderNumber: string;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserIds: Array<{ id: string; email: string }>;
    paidAmountDisplay: string;
    outstandingDisplay: string;
    paymentStatus: string;
    reference?: string;
  }): Promise<void> {
    const portalUrl = `${this.env.NEXT_PUBLIC_PORTAL_URL.replace(/\/+$/, '')}/orders/${params.orderId}`;
    const lines = [
      `Dear ${params.buyerCompany},`,
      '',
      `We have verified and recorded payment receipt of ${params.paidAmountDisplay} against Export Order ${params.orderNumber}.`,
      params.reference ? `Payment Reference: ${params.reference}` : null,
      `Updated Payment Status: ${params.paymentStatus.toUpperCase()}`,
      `Remaining Outstanding Balance: ${params.outstandingDisplay}`,
      `View Payment Ledger: ${portalUrl}`,
    ].filter((l): l is string => Boolean(l));

    await this.notifyBuyerAndAdmin({
      eventType: 'order_payment_received',
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      buyerId: params.buyerId,
      buyerCompany: params.buyerCompany,
      buyerEmail: params.buyerEmail,
      buyerUserIds: params.buyerUserIds,
      adminSubject: `[${params.orderNumber}] Payment Verified (${params.paidAmountDisplay})`,
      buyerSubject: `Payment Confirmation [${params.orderNumber}] — JD Enterprises`,
      bodyLines: lines,
      extraPayload: { paymentStatus: params.paymentStatus },
    });
  }
}

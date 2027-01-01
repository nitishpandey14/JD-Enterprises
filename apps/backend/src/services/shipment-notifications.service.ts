import { SHIPMENT_STATUS_LABELS, type ShipmentStatus } from '@jd/shared';
import { NotificationModel } from '@jd/database';
import type { AppEnv } from '../config/env.js';
import { safeErrorMessage } from '../config/logger.js';
import type { EmailService } from './email.service.js';

interface ShipmentDispatchParams {
  recipientUserId?: string | null;
  recipientEmail?: string | null;
  eventType: string;
  subject: string;
  html: string;
  text: string;
  payload?: Record<string, unknown>;
}

export class ShipmentNotificationsService {
  constructor(
    private readonly env: AppEnv,
    private readonly emailService: EmailService,
  ) {}

  private async dispatch(input: ShipmentDispatchParams): Promise<void> {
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
    shipmentId: string;
    shipmentNumber: string;
    orderNumber: string;
    buyerId: string;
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
      shipmentId: params.shipmentId,
      shipmentNumber: params.shipmentNumber,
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

  async notifyShipmentCreated(params: {
    shipmentId: string;
    shipmentNumber: string;
    orderNumber: string;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserIds: Array<{ id: string; email: string }>;
    portOfLoading: string;
    destinationPort: string;
  }): Promise<void> {
    await this.notifyBuyerAndAdmin({
      ...params,
      eventType: 'shipment_created',
      adminSubject: `Shipment Scheduled: ${params.shipmentNumber} (${params.orderNumber})`,
      buyerSubject: `Shipment ${params.shipmentNumber} Scheduled for Your Order ${params.orderNumber}`,
      bodyLines: [
        `Shipment ${params.shipmentNumber} has been scheduled for export order ${params.orderNumber}.`,
        `Consignee: ${params.buyerCompany}`,
        `Routing: ${params.portOfLoading} -> ${params.destinationPort}`,
      ],
    });
  }

  async notifyShipmentMilestone(params: {
    shipmentId: string;
    shipmentNumber: string;
    orderNumber: string;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserIds: Array<{ id: string; email: string }>;
    status: ShipmentStatus;
    milestoneTitle: string;
    location?: string;
    notes?: string;
  }): Promise<void> {
    const label = SHIPMENT_STATUS_LABELS[params.status] ?? params.status;
    await this.notifyBuyerAndAdmin({
      ...params,
      eventType: 'shipment_milestone',
      adminSubject: `Shipment Milestone: ${params.shipmentNumber} — ${params.milestoneTitle}`,
      buyerSubject: `Shipment Update (${params.shipmentNumber}): ${params.milestoneTitle}`,
      bodyLines: [
        `Shipment ${params.shipmentNumber} for Order ${params.orderNumber} recorded a new milestone.`,
        `Milestone: ${params.milestoneTitle} (Stage: ${label})`,
        params.location ? `Location: ${params.location}` : '',
        params.notes ? `Details: ${params.notes}` : '',
      ].filter(Boolean),
      extraPayload: { status: params.status, milestoneTitle: params.milestoneTitle },
    });
  }

  async notifyExportDocumentShared(params: {
    shipmentId: string;
    shipmentNumber: string;
    orderNumber: string;
    buyerId: string;
    buyerCompany: string;
    buyerEmail: string;
    buyerUserIds: Array<{ id: string; email: string }>;
    documentTitle: string;
    category: string;
  }): Promise<void> {
    await this.notifyBuyerAndAdmin({
      ...params,
      eventType: 'export_document_shared',
      adminSubject: `Export Document Shared with Buyer: ${params.documentTitle} (${params.shipmentNumber})`,
      buyerSubject: `New Export Document Available: ${params.documentTitle}`,
      bodyLines: [
        `An authorized export document has been published to your Buyer Portal Document Centre.`,
        `Document: ${params.documentTitle} (${params.category})`,
        `Order / Shipment: ${params.orderNumber} / ${params.shipmentNumber}`,
      ],
    });
  }
}

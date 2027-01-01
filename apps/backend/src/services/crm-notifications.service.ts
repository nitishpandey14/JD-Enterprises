import { NotificationModel } from '@jd/database';
import type { AppEnv } from '../config/env.js';
import { safeErrorMessage } from '../config/logger.js';
import type { EmailService } from './email.service.js';

export interface NotificationEmailDispatch {
  recipientUserId?: string | null;
  recipientEmail?: string | null;
  eventType: string;
  subject: string;
  html: string;
  text: string;
  payload?: Record<string, unknown>;
}

export class CrmNotificationsService {
  constructor(
    private readonly env: AppEnv,
    private readonly emailService: EmailService,
  ) {}

  private async dispatchEmailAndLog(input: NotificationEmailDispatch): Promise<void> {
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

  async notifyNewEnquiry(params: {
    enquiryId: string;
    referenceCode: string;
    companyName: string;
    contactName: string;
    buyerEmail: string;
    country: string;
    productInterest: string;
    quantity?: string;
    leadScore: number;
  }): Promise<void> {
    const adminSubject = `[${params.referenceCode}] New Export Enquiry — ${params.companyName} (${params.country})`;
    const adminText = [
      `New enquiry received via JD Enterprises platform.`,
      `Reference: ${params.referenceCode}`,
      `Company: ${params.companyName}`,
      `Contact: ${params.contactName} (${params.buyerEmail})`,
      `Country: ${params.country}`,
      `Commodity: ${params.productInterest}`,
      `Quantity: ${params.quantity || 'Not specified'}`,
      `Initial Lead Score: ${params.leadScore}/100`,
    ].join('\n');

    await this.dispatchEmailAndLog({
      recipientEmail: this.env.ADMIN_NOTIFICATION_EMAIL,
      eventType: 'crm.enquiry.new_admin',
      subject: adminSubject,
      html: `<p><strong>${params.referenceCode}</strong> — New trade enquiry received from <strong>${params.companyName}</strong> (${params.country}).</p><ul><li>Commodity: ${params.productInterest}</li><li>Quantity: ${params.quantity || 'Not specified'}</li><li>Lead Score: ${params.leadScore}/100</li></ul>`,
      text: adminText,
      payload: { enquiryId: params.enquiryId, referenceCode: params.referenceCode },
    });

    const buyerSubject = `JD Enterprises — Trade Enquiry Received (${params.referenceCode})`;
    const buyerText = [
      `Dear ${params.contactName},`,
      '',
      `Thank you for contacting JD Enterprises (Bhopal, Madhya Pradesh, India).`,
      `We have logged your trade enquiry under reference ${params.referenceCode} for ${params.productInterest}.`,
      `Our export desk will review your requirements and follow up with you shortly.`,
      '',
      `Direct Trade Desk: ${this.env.ADMIN_NOTIFICATION_EMAIL}`,
    ].join('\n');

    await this.dispatchEmailAndLog({
      recipientEmail: params.buyerEmail,
      eventType: 'crm.enquiry.buyer_acknowledgement',
      subject: buyerSubject,
      html: `<p>Dear ${params.contactName},</p><p>Thank you for contacting <strong>JD Enterprises</strong>. Your enquiry has been recorded under reference <strong>${params.referenceCode}</strong> for <strong>${params.productInterest}</strong>.</p><p>Our Bhopal export desk will review your requirements and contact you shortly.</p>`,
      text: buyerText,
      payload: { enquiryId: params.enquiryId, referenceCode: params.referenceCode },
    });
  }

  async notifyEnquiryAssigned(params: {
    enquiryId: string;
    referenceCode: string;
    companyName: string;
    productInterest: string;
    assigneeUserId: string;
    assigneeEmail: string;
    assigneeName: string;
    assignedByEmail: string;
  }): Promise<void> {
    await this.dispatchEmailAndLog({
      recipientUserId: params.assigneeUserId,
      recipientEmail: params.assigneeEmail,
      eventType: 'crm.enquiry.assigned',
      subject: `[${params.referenceCode}] Enquiry Assigned to You — ${params.companyName}`,
      html: `<p>Hello ${params.assigneeName},</p><p>Enquiry <strong>${params.referenceCode}</strong> (${params.companyName} — ${params.productInterest}) was assigned to you by ${params.assignedByEmail}.</p>`,
      text: `Hello ${params.assigneeName},\n\nEnquiry ${params.referenceCode} (${params.companyName} - ${params.productInterest}) was assigned to you by ${params.assignedByEmail}.`,
      payload: { enquiryId: params.enquiryId, referenceCode: params.referenceCode },
    });
  }

  async notifyFollowUpReminder(params: {
    enquiryId: string;
    referenceCode: string;
    companyName: string;
    followUpAt: Date;
    followUpNote?: string;
    recipientUserId?: string | null;
    recipientEmail: string;
  }): Promise<void> {
    await this.dispatchEmailAndLog({
      recipientUserId: params.recipientUserId ?? null,
      recipientEmail: params.recipientEmail,
      eventType: 'crm.enquiry.follow_up_reminder',
      subject: `[Follow-Up Reminder] ${params.referenceCode} — ${params.companyName}`,
      html: `<p>Follow-up scheduled for <strong>${params.followUpAt.toISOString()}</strong> on enquiry <strong>${params.referenceCode}</strong> (${params.companyName}).</p>${params.followUpNote ? `<p>Note: ${params.followUpNote}</p>` : ''}`,
      text: `Follow-up reminder for ${params.referenceCode} (${params.companyName}) at ${params.followUpAt.toISOString()}.\n${params.followUpNote ?? ''}`,
      payload: { enquiryId: params.enquiryId, referenceCode: params.referenceCode },
    });
  }

  async notifyStatusChange(params: {
    enquiryId: string;
    referenceCode: string;
    companyName: string;
    contactName: string;
    buyerEmail: string;
    previousStatus: string;
    newStatus: string;
    assigneeUserId?: string | null;
    assigneeEmail?: string | null;
  }): Promise<void> {
    if (params.assigneeUserId || params.assigneeEmail) {
      await this.dispatchEmailAndLog({
        recipientUserId: params.assigneeUserId ?? null,
        recipientEmail: params.assigneeEmail ?? null,
        eventType: 'crm.enquiry.status_changed',
        subject: `[${params.referenceCode}] Status Updated: ${params.previousStatus} → ${params.newStatus}`,
        html: `<p>Enquiry <strong>${params.referenceCode}</strong> (${params.companyName}) moved from <code>${params.previousStatus}</code> to <code>${params.newStatus}</code>.</p>`,
        text: `Enquiry ${params.referenceCode} (${params.companyName}) changed status from ${params.previousStatus} to ${params.newStatus}.`,
        payload: {
          enquiryId: params.enquiryId,
          referenceCode: params.referenceCode,
          previousStatus: params.previousStatus,
          newStatus: params.newStatus,
        },
      });
    }
  }
}

import type { AppEnv } from '../config/env.js';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailSendResult {
  delivered: boolean;
  provider: 'console' | 'resend' | 'memory';
  messageId?: string;
}

export interface EmailService {
  send(message: EmailMessage): Promise<EmailSendResult>;
  getMemoryOutbox(): EmailMessage[];
}

export function createEmailService(
  env: Pick<AppEnv, 'EMAIL_DRIVER' | 'RESEND_API_KEY' | 'EMAIL_FROM' | 'NODE_ENV'>,
): EmailService {
  const memoryOutbox: EmailMessage[] = [];

  return {
    async send(message: EmailMessage): Promise<EmailSendResult> {
      if (env.EMAIL_DRIVER === 'memory' || env.NODE_ENV === 'test') {
        memoryOutbox.push(message);
        return {
          delivered: true,
          provider: 'memory',
          messageId: `mem_${Date.now()}`,
        };
      }

      if (env.EMAIL_DRIVER === 'resend') {
        if (!env.RESEND_API_KEY) {
          throw new Error('RESEND_API_KEY is required when EMAIL_DRIVER=resend');
        }
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: env.EMAIL_FROM,
            to: [message.to],
            subject: message.subject,
            html: message.html,
            text: message.text,
          }),
        });
        if (!response.ok) {
          throw new Error(`Resend API error: HTTP ${response.status}`);
        }
        const data = (await response.json()) as { id?: string };
        return {
          delivered: true,
          provider: 'resend',
          messageId: data.id,
        };
      }

      // Console dev sink (never prints reset tokens/passwords in production because production uses resend)
      console.info(`[email:console] to=${message.to} subject="${message.subject}"`);
      return {
        delivered: true,
        provider: 'console',
        messageId: `console_${Date.now()}`,
      };
    },

    getMemoryOutbox() {
      return [...memoryOutbox];
    },
  };
}

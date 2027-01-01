import type { Metadata } from 'next';
import './globals.css';
import { COMPANY_INFO } from '@jd/shared';
import { ToastProvider } from '@jd/ui';
import { PortalAuthProvider } from '@/lib/portal-auth-context';

export const metadata: Metadata = {
  title: `${COMPANY_INFO.name} | B2B Buyer Portal`,
  description:
    'Isolated B2B buyer portal for submitting export RFQs, reviewing quotations, downloading PDF offers, and managing trade responses.',
};

export default function PortalRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-jd-bg font-sans text-jd-ink antialiased">
        <ToastProvider>
          <PortalAuthProvider>{children}</PortalAuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}

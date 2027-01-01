import type { Metadata } from 'next';
import './globals.css';
import { COMPANY_INFO } from '@jd/shared';
import { ToastProvider } from '@jd/ui';
import { AdminAuthProvider } from '@/lib/auth-context';

export const metadata: Metadata = {
  title: `${COMPANY_INFO.name} | Operations & Export Admin`,
  description: 'Internal export operations, CRM, CMS, quotations, orders, shipments, and finance dashboard.',
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-jd-bg font-sans text-jd-ink antialiased">
        <ToastProvider>
          <AdminAuthProvider>{children}</AdminAuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}

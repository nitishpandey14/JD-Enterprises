import type { Metadata } from 'next';
import './globals.css';
import { ToastProvider } from '@jd/ui';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { ThemeStyleInjector } from '@/components/ThemeStyleInjector';
import { fetchPublicBootstrap } from '@/lib/cms';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const bootstrap = await fetchPublicBootstrap();
  const company = bootstrap.contactAndSocial.companyName;
  const faviconUrl = bootstrap.themeAndBranding.faviconUrl;

  return {
    title: {
      default: `${company} | International Agricultural Commodities Export`,
      template: `%s | ${company}`,
    },
    description: `${company} — ${bootstrap.contactAndSocial.location} agricultural commodity import & export house supplying Indian Basmati/Non-Basmati Rice and Non-GMO Yellow Soybean to global buyers.`,
    ...(faviconUrl ? { icons: { icon: faviconUrl } } : {}),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const bootstrap = await fetchPublicBootstrap();

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-jd-bg font-sans text-jd-ink antialiased">
        <ThemeStyleInjector branding={bootstrap.themeAndBranding} />
        <ToastProvider>
          <SiteHeader bootstrap={bootstrap} />
          <main className="flex-1">{children}</main>
          <SiteFooter bootstrap={bootstrap} />
        </ToastProvider>
      </body>
    </html>
  );
}

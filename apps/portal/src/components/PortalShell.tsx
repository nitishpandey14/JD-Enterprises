'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Shield,
  Ship,
  X,
} from 'lucide-react';
import { BrandLogo, LoadingState, cn } from '@jd/ui';
import { usePortalAuth } from '@/lib/portal-auth-context';
import { PortalApiStatus } from '@/components/PortalApiStatus';

export function PortalShell({ children }: { children: ReactNode }) {
  const { user, loading, logout } = usePortalAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const publicSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-white via-jd-ice to-white p-6">
        <LoadingState label="Verifying isolated buyer session..." />
      </div>
    );
  }

  const navItems = [
    { label: 'Buyer Dashboard', href: '/', icon: LayoutDashboard },
    { label: 'Product Catalogue', href: '/products', icon: Package },
    { label: 'New RFQ', href: '/rfqs/new', icon: Plus },
    { label: 'My RFQs', href: '/rfqs', icon: FileText },
    { label: 'Quotations', href: '/quotations', icon: FileSpreadsheet },
    { label: 'My Orders', href: '/orders', icon: ClipboardList },
    { label: 'Shipments & Tracking', href: '/shipments', icon: Ship },
    { label: 'Document Centre', href: '/documents', icon: FolderKanban },
    { label: 'Notifications', href: '/notifications', icon: Bell },
    { label: 'Company Profile', href: '/profile', icon: Building2 },
  ];

  async function handleLogout() {
    await logout();
    router.replace('/login');
  }

  const navBlock = (
    <div className="flex h-full flex-col justify-between overflow-y-auto bg-white p-5">
      <div>
        <div className="flex items-center justify-between border-b border-jd-border pb-4">
          <BrandLogo tone="dark" size="sm" subtitle="Buyer Portal" />
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-jd-muted hover:bg-jd-ice hover:text-jd-deep lg:hidden"
            aria-label="Close portal menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-6 space-y-1" aria-label="Buyer Portal Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : item.href === '/rfqs'
                  ? pathname === '/rfqs' ||
                    (pathname.startsWith('/rfqs/') && pathname !== '/rfqs/new')
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all',
                  active
                    ? 'bg-jd-ice text-jd-blue shadow-[inset_3px_0_0_#287DB8]'
                    : 'text-jd-ink/80 hover:bg-jd-ice/55 hover:text-jd-deep',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 border-t border-jd-border pt-4">
          <a
            href={publicSiteUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-xl border border-jd-border bg-jd-ice/50 px-3.5 py-2.5 text-xs font-bold text-jd-deep transition-colors hover:border-jd-sky hover:text-jd-blue"
          >
            <span>Public Export Website</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="mt-6 border-t border-jd-border pt-4 text-xs">
        <div className="mb-3 rounded-2xl border border-jd-border bg-jd-ice/70 p-3.5">
          <p className="truncate font-bold text-jd-deep">{user.fullName}</p>
          <p className="truncate text-jd-muted">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-jd-border bg-white px-3 py-2 font-semibold text-jd-deep shadow-xs transition-colors hover:border-jd-sky hover:bg-jd-ice"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-jd-ice/25 lg:flex-row">
      <aside className="hidden w-72 shrink-0 border-r border-jd-border bg-white shadow-[4px_0_24px_-12px_rgba(23,76,117,0.08)] lg:block">
        {navBlock}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 border-r border-jd-border bg-white shadow-dimensional">
            {navBlock}
          </div>
          <div
            className="flex-1 bg-jd-deep/30 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4 border-b border-jd-border bg-white/90 px-5 py-3.5 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open portal navigation"
              className="rounded-xl border border-jd-border bg-white p-2 text-jd-deep shadow-xs hover:bg-jd-ice lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm font-bold text-jd-deep">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-jd-ice text-jd-blue">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </div>
              <span>JD Enterprises B2B Buyer Portal</span>
            </div>
          </div>
          <PortalApiStatus />
        </header>

        <main className="flex-1 p-5 sm:p-8">{children}</main>
      </div>
    </div>
  );
}

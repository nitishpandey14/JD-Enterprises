'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Eye,
  Factory,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Globe,
  HelpCircle,
  History,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  Layers,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  Navigation,
  Package,
  Palette,
  PanelBottom,
  PanelLeftClose,
  PanelLeftOpen,
  PanelTop,
  Phone,
  Plus,
  Rocket,
  Search,
  Settings2,
  ShieldCheck,
  Ship,
  Sliders,
  Sparkles,
  TrendingUp,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { PERMISSIONS } from '@jd/shared';
import { Badge, BrandLogo, LoadingState, cn } from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import { AdminApiStatus } from '@/components/AdminApiStatus';

export function AdminShell({ children }: { children: ReactNode }) {
  const { user, loading, logout, hasPermission } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [cmsExpanded, setCmsExpanded] = useState(true);
  const [crmExpanded, setCrmExpanded] = useState(true);
  const [rfqExpanded, setRfqExpanded] = useState(true);
  const [ordersExpanded, setOrdersExpanded] = useState(true);
  const [procurementExpanded, setProcurementExpanded] = useState(true);
  const [shipmentsExpanded, setShipmentsExpanded] = useState(true);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.mfaEnrollmentRequired) {
      router.replace('/mfa-setup');
    }
  }, [loading, user, router]);

  if (loading || !user || user.mfaEnrollmentRequired) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-white via-jd-ice to-white p-6">
        <LoadingState label="Verifying secure admin session..." />
      </div>
    );
  }

  const coreNavItems = [
    { label: 'Overview', href: '/', icon: LayoutDashboard, visible: true },
    {
      label: 'Products & Catalog',
      href: '/products',
      icon: Package,
      visible: hasPermission(PERMISSIONS.PRODUCTS_READ),
    },
    {
      label: 'Staff & Roles',
      href: '/staff',
      icon: Users,
      visible: hasPermission(PERMISSIONS.USERS_READ) || hasPermission(PERMISSIONS.ROLES_MANAGE),
    },
    {
      label: 'Audit Logs',
      href: '/audit-logs',
      icon: Activity,
      visible: hasPermission(PERMISSIONS.AUDIT_READ),
    },
    {
      label: 'Account Security',
      href: '/security',
      icon: Lock,
      visible: true,
    },
  ].filter((item) => item.visible);

  const canAccessCrm =
    hasPermission(PERMISSIONS.ENQUIRIES_READ) ||
    hasPermission(PERMISSIONS.BUYERS_READ) ||
    hasPermission(PERMISSIONS.CRM_READ);

  const crmSubmodules = [
    {
      label: 'CRM Dashboard',
      href: '/crm',
      icon: BarChart3,
      visible:
        hasPermission(PERMISSIONS.ENQUIRIES_READ) ||
        hasPermission(PERMISSIONS.CRM_READ) ||
        hasPermission(PERMISSIONS.REPORTS_READ),
    },
    {
      label: 'Enquiries',
      href: '/crm/enquiries',
      icon: Inbox,
      visible: hasPermission(PERMISSIONS.ENQUIRIES_READ),
    },
    {
      label: 'Lead Pipeline & Reports',
      href: '/crm/leads',
      icon: TrendingUp,
      visible: hasPermission(PERMISSIONS.ENQUIRIES_READ) || hasPermission(PERMISSIONS.CRM_READ),
    },
    {
      label: 'Buyers CRM',
      href: '/crm/buyers',
      icon: Building2,
      visible: hasPermission(PERMISSIONS.BUYERS_READ),
    },
    {
      label: 'Follow-Ups Queue',
      href: '/crm/follow-ups',
      icon: CalendarClock,
      visible: hasPermission(PERMISSIONS.ENQUIRIES_READ),
    },
    {
      label: 'CRM Settings',
      href: '/crm/settings',
      icon: Settings2,
      visible: hasPermission(PERMISSIONS.ENQUIRIES_READ) || hasPermission(PERMISSIONS.CRM_READ),
    },
  ].filter((item) => item.visible);

  const canAccessCms =
    hasPermission(PERMISSIONS.CMS_READ) ||
    hasPermission(PERMISSIONS.MEDIA_READ) ||
    hasPermission(PERMISSIONS.PRODUCTS_READ);

  const cmsSubmodules = [
    {
      label: 'Website Overview',
      href: '/cms',
      icon: Globe,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Homepage Builder',
      href: '/cms/homepage',
      icon: Sparkles,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Pages Manager',
      href: '/cms/pages',
      icon: FileText,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Header Manager',
      href: '/cms/header',
      icon: PanelTop,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Footer Manager',
      href: '/cms/footer',
      icon: PanelBottom,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Navigation Manager',
      href: '/cms/navigation',
      icon: Navigation,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Hero Slider Manager',
      href: '/cms/hero-slider',
      icon: Sliders,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Section Manager',
      href: '/cms/sections',
      icon: Layers,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Product Content Manager',
      href: '/cms/products',
      icon: Package,
      visible: hasPermission(PERMISSIONS.PRODUCTS_READ),
    },
    {
      label: 'Media Library',
      href: '/cms/media',
      icon: ImageIcon,
      visible: hasPermission(PERMISSIONS.MEDIA_READ),
    },
    {
      label: 'Theme & Branding',
      href: '/cms/theme',
      icon: Palette,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'SEO Manager',
      href: '/cms/seo',
      icon: Search,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Contact & Social Settings',
      href: '/cms/contact',
      icon: Phone,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'FAQ Manager',
      href: '/cms/faqs',
      icon: HelpCircle,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Preview Website',
      href: '/cms/preview',
      icon: Eye,
      visible: hasPermission(PERMISSIONS.CMS_PREVIEW) || hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Publish Management',
      href: '/cms/publish',
      icon: Rocket,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
    {
      label: 'Version History',
      href: '/cms/versions',
      icon: History,
      visible: hasPermission(PERMISSIONS.CMS_READ),
    },
  ].filter((item) => item.visible);

  const canAccessRfqQuote =
    hasPermission(PERMISSIONS.RFQS_READ) || hasPermission(PERMISSIONS.QUOTATIONS_READ);

  const rfqQuoteSubmodules = [
    {
      label: 'Quotations Dashboard',
      href: '/quotations/dashboard',
      icon: BarChart3,
      visible:
        hasPermission(PERMISSIONS.QUOTATIONS_READ) ||
        hasPermission(PERMISSIONS.RFQS_READ) ||
        hasPermission(PERMISSIONS.REPORTS_READ),
    },
    {
      label: 'RFQs Management',
      href: '/rfqs',
      icon: FileText,
      visible: hasPermission(PERMISSIONS.RFQS_READ),
    },
    {
      label: 'Quotations',
      href: '/quotations',
      icon: FileSpreadsheet,
      visible: hasPermission(PERMISSIONS.QUOTATIONS_READ),
    },
  ].filter((item) => item.visible);

  const canAccessOrders = hasPermission(PERMISSIONS.ORDERS_READ);

  const orderSubmodules = [
    {
      label: 'Orders Dashboard',
      href: '/orders/dashboard',
      icon: BarChart3,
      visible:
        hasPermission(PERMISSIONS.ORDERS_READ) || hasPermission(PERMISSIONS.REPORTS_READ),
    },
    {
      label: 'All Export Orders',
      href: '/orders',
      icon: ClipboardList,
      visible: hasPermission(PERMISSIONS.ORDERS_READ),
    },
    {
      label: 'New Export Order',
      href: '/orders/new',
      icon: Plus,
      visible: hasPermission(PERMISSIONS.ORDERS_WRITE),
    },
  ].filter((item) => item.visible);

  const canAccessProcurement =
    hasPermission(PERMISSIONS.SUPPLIERS_READ) ||
    hasPermission(PERMISSIONS.PROCUREMENTS_READ) ||
    hasPermission(PERMISSIONS.INVENTORY_READ);

  const procurementSubmodules = [
    {
      label: 'Procurement Dashboard',
      href: '/procurement',
      icon: BarChart3,
      visible:
        hasPermission(PERMISSIONS.PROCUREMENTS_READ) ||
        hasPermission(PERMISSIONS.SUPPLIERS_READ),
    },
    {
      label: 'Suppliers & Catalog',
      href: '/suppliers',
      icon: Factory,
      visible: hasPermission(PERMISSIONS.SUPPLIERS_READ),
    },
    {
      label: 'Procurement Requests',
      href: '/procurement/requests',
      icon: ClipboardList,
      visible: hasPermission(PERMISSIONS.PROCUREMENTS_READ),
    },
    {
      label: 'Purchase Orders',
      href: '/procurement/purchase-orders',
      icon: FileSpreadsheet,
      visible: hasPermission(PERMISSIONS.PROCUREMENTS_READ),
    },
    {
      label: 'Goods Receiving & QC',
      href: '/procurement/goods-receipts',
      icon: ClipboardCheck,
      visible: hasPermission(PERMISSIONS.PROCUREMENTS_READ),
    },
    {
      label: 'Inventory Ledger',
      href: '/procurement/inventory',
      icon: Warehouse,
      visible:
        hasPermission(PERMISSIONS.INVENTORY_READ) ||
        hasPermission(PERMISSIONS.PROCUREMENTS_READ),
    },
  ].filter((item) => item.visible);

  const canAccessShipments =
    hasPermission(PERMISSIONS.SHIPMENTS_READ) || hasPermission(PERMISSIONS.DOCUMENTS_READ);

  const shipmentSubmodules = [
    {
      label: 'Shipments Dashboard',
      href: '/shipments',
      icon: Ship,
      visible:
        hasPermission(PERMISSIONS.SHIPMENTS_READ) || hasPermission(PERMISSIONS.REPORTS_READ),
    },
    {
      label: 'Schedule Shipment',
      href: '/shipments/new',
      icon: Plus,
      visible: hasPermission(PERMISSIONS.SHIPMENTS_WRITE),
    },
    {
      label: 'Export Documentation',
      href: '/documents',
      icon: FolderKanban,
      visible: hasPermission(PERMISSIONS.DOCUMENTS_READ),
    },
    {
      label: 'Export Checklist Config',
      href: '/documents/checklist',
      icon: ListChecks,
      visible: hasPermission(PERMISSIONS.DOCUMENTS_READ) || hasPermission(PERMISSIONS.SHIPMENTS_READ),
    },
  ].filter((item) => item.visible);

  const upcomingModules = [
    { label: 'Finance & Reports', phase: 'Phase 11' },
  ];

  async function handleLogout() {
    await logout();
    router.replace('/login');
  }

  function navLinkCls(active: boolean, compact = false) {
    return cn(
      'flex items-center gap-2.5 rounded-xl font-medium transition-all',
      compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-sm',
      active
        ? 'bg-jd-ice font-bold text-jd-blue shadow-[inset_3px_0_0_#287DB8]'
        : 'text-jd-ink/80 hover:bg-jd-ice/55 hover:text-jd-deep',
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto bg-white p-4">
      <div>
        <div className="flex items-center justify-between border-b border-jd-border pb-4">
          <BrandLogo tone="dark" size="sm" subtitle="Operations ERP" />
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-jd-muted hover:bg-jd-ice hover:text-jd-deep lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-5 space-y-1" aria-label="Admin navigation">
          {coreNavItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link key={item.href} href={item.href} className={navLinkCls(active)}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {canAccessCrm && crmSubmodules.length > 0 ? (
          <div className="mt-5 border-t border-jd-border pt-4">
            <button
              type="button"
              onClick={() => setCrmExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-bold tracking-[0.14em] text-jd-blue uppercase hover:bg-jd-ice/70"
            >
              <span>Enquiries &amp; CRM ({crmSubmodules.length})</span>
              {crmExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {crmExpanded ? (
              <nav className="mt-1.5 space-y-0.5" aria-label="CRM and Enquiry navigation">
                {crmSubmodules.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/crm'
                      ? pathname === '/crm'
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link key={item.href} href={item.href} className={navLinkCls(active, true)}>
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </div>
        ) : null}

        {canAccessRfqQuote && rfqQuoteSubmodules.length > 0 ? (
          <div className="mt-5 border-t border-jd-border pt-4">
            <button
              type="button"
              onClick={() => setRfqExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-bold tracking-[0.14em] text-jd-blue uppercase hover:bg-jd-ice/70"
            >
              <span>RFQs &amp; Quotations ({rfqQuoteSubmodules.length})</span>
              {rfqExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {rfqExpanded ? (
              <nav className="mt-1.5 space-y-0.5" aria-label="RFQ and Quotation navigation">
                {rfqQuoteSubmodules.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/quotations'
                      ? pathname === '/quotations' ||
                        (pathname.startsWith('/quotations/') &&
                          !pathname.startsWith('/quotations/dashboard'))
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link key={item.href} href={item.href} className={navLinkCls(active, true)}>
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </div>
        ) : null}

        {canAccessOrders && orderSubmodules.length > 0 ? (
          <div className="mt-5 border-t border-jd-border pt-4">
            <button
              type="button"
              onClick={() => setOrdersExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-bold tracking-[0.14em] text-jd-blue uppercase hover:bg-jd-ice/70"
            >
              <span>Orders Management ({orderSubmodules.length})</span>
              {ordersExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {ordersExpanded ? (
              <nav className="mt-1.5 space-y-0.5" aria-label="Order Management navigation">
                {orderSubmodules.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/orders'
                      ? pathname === '/orders' ||
                        (pathname.startsWith('/orders/') &&
                          !pathname.startsWith('/orders/dashboard') &&
                          pathname !== '/orders/new')
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link key={item.href} href={item.href} className={navLinkCls(active, true)}>
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </div>
        ) : null}

        {canAccessProcurement && procurementSubmodules.length > 0 ? (
          <div className="mt-5 border-t border-jd-border pt-4">
            <button
              type="button"
              onClick={() => setProcurementExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-bold tracking-[0.14em] text-jd-blue uppercase hover:bg-jd-ice/70"
            >
              <span>Suppliers &amp; Procurement ({procurementSubmodules.length})</span>
              {procurementExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {procurementExpanded ? (
              <nav className="mt-1.5 space-y-0.5" aria-label="Suppliers and Procurement navigation">
                {procurementSubmodules.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/procurement'
                      ? pathname === '/procurement'
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link key={item.href} href={item.href} className={navLinkCls(active, true)}>
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </div>
        ) : null}

        {canAccessShipments && shipmentSubmodules.length > 0 ? (
          <div className="mt-5 border-t border-jd-border pt-4">
            <button
              type="button"
              onClick={() => setShipmentsExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-bold tracking-[0.14em] text-jd-blue uppercase hover:bg-jd-ice/70"
            >
              <span>Shipments &amp; Export Docs ({shipmentSubmodules.length})</span>
              {shipmentsExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {shipmentsExpanded ? (
              <nav className="mt-1.5 space-y-0.5" aria-label="Shipments and Export Documentation navigation">
                {shipmentSubmodules.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/shipments'
                      ? pathname === '/shipments'
                      : item.href === '/documents'
                        ? pathname === '/documents'
                        : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link key={item.href} href={item.href} className={navLinkCls(active, true)}>
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </div>
        ) : null}

        {canAccessCms && cmsSubmodules.length > 0 ? (
          <div className="mt-5 border-t border-jd-border pt-4">
            <button
              type="button"
              onClick={() => setCmsExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-bold tracking-[0.14em] text-jd-blue uppercase hover:bg-jd-ice/70"
            >
              <span>Website Management ({cmsSubmodules.length})</span>
              {cmsExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
            {cmsExpanded ? (
              <nav className="mt-1.5 space-y-0.5" aria-label="Website Management navigation">
                {cmsSubmodules.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/cms'
                      ? pathname === '/cms'
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link key={item.href} href={item.href} className={navLinkCls(active, true)}>
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 border-t border-jd-border pt-4">
          <p className="px-2 text-[10px] font-bold tracking-wider text-jd-muted uppercase">
            Roadmap Modules
          </p>
          <div className="mt-1.5 space-y-1">
            {upcomingModules.map((mod) => (
              <div
                key={mod.label}
                className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-jd-muted"
              >
                <span>{mod.label}</span>
                <span className="rounded bg-jd-ice px-1.5 py-0.5 text-[10px] font-semibold text-jd-blue">
                  {mod.phase}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 border-t border-jd-border pt-4">
        <div className="mb-3 rounded-2xl border border-jd-border bg-jd-ice/70 p-3 text-xs">
          <p className="truncate font-bold text-jd-deep">{user.fullName}</p>
          <p className="truncate text-jd-muted">{user.email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone="blue">{user.roleDisplayName}</Badge>
            {user.mfaEnabled ? (
              <Badge tone="success" className="text-[10px]">
                MFA Active
              </Badge>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-jd-border bg-white px-3 py-2 text-xs font-semibold text-jd-deep shadow-xs transition-colors hover:border-jd-sky hover:bg-jd-ice"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-jd-ice/25 lg:flex-row">
      {!sidebarHidden ? (
        <aside className="hidden w-72 shrink-0 border-r border-jd-border bg-white shadow-[4px_0_24px_-12px_rgba(23,76,117,0.08)] lg:block">
          {sidebarContent}
        </aside>
      ) : null}

      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 border-r border-jd-border bg-white shadow-dimensional">
            {sidebarContent}
          </div>
          <div
            className="flex-1 bg-jd-deep/30 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4 border-b border-jd-border bg-white/90 px-5 py-3.5 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="rounded-xl border border-jd-border bg-white p-2 text-jd-deep shadow-xs hover:bg-jd-ice lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarHidden((prev) => !prev)}
              aria-label={sidebarHidden ? 'Show navigation sidebar' : 'Collapse navigation sidebar'}
              className="hidden rounded-xl border border-jd-border bg-white p-2 text-jd-deep shadow-xs transition-colors hover:border-jd-sky hover:bg-jd-ice lg:inline-flex"
            >
              {sidebarHidden ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
            <div className="flex items-center gap-2 text-sm font-bold text-jd-deep">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-jd-ice text-jd-blue">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <span>JD Enterprises Operations Platform</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge tone="ice" className="hidden sm:inline-flex">
              {user.roleDisplayName}
            </Badge>
            <AdminApiStatus />
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8">{children}</main>
      </div>
    </div>
  );
}

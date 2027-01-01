'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  Download,
  ExternalLink,
  Plus,
  Search,
} from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  BUYER_CLASSIFICATIONS,
  CURRENCIES,
  INCOTERMS,
  PERMISSIONS,
  type BuyerClassification,
  type CurrencyCode,
  type IncotermCode,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Modal,
  Select,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import {
  CLASSIFICATION_LABELS,
  downloadAdminCrmFile,
  ONBOARDING_TONES,
  type AdminBuyerDto,
  type CrmStaffMemberDto,
} from '@/lib/crm-types';

export default function BuyersDirectoryPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(PERMISSIONS.BUYERS_WRITE);
  const canExport = hasPermission(PERMISSIONS.CRM_EXPORT);

  const [buyers, setBuyers] = useState<AdminBuyerDto[]>([]);
  const [staff, setStaff] = useState<CrmStaffMemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [classificationFilter, setClassificationFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [totalCount, setTotalCount] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<{
    message: string;
    details: Array<{ field?: string; message: string }>;
  } | null>(null);

  const [form, setForm] = useState({
    companyName: '',
    country: '',
    region: '',
    city: '',
    primaryEmail: '',
    phone: '',
    website: '',
    businessType: 'Import & Trading',
    classification: 'importer' as BuyerClassification,
    productInterestsText: '1121 Steam Basmati Rice',
    preferredPackagingText: '25 kg PP Woven Bags',
    destinationPortsText: '',
    communicationPreference: 'email' as 'email' | 'phone' | 'whatsapp',
    preferredIncoterms: 'CIF' as IncotermCode,
    preferredCurrency: 'USD' as CurrencyCode,
    onboardingStatus: 'active' as 'lead' | 'invited' | 'active' | 'suspended',
    accountOwnerId: '',
    primaryContactName: '',
    primaryContactRole: 'Procurement Manager',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (statusFilter !== 'all') qs.set('onboardingStatus', statusFilter);
      if (classificationFilter !== 'all') qs.set('classification', classificationFilter);
      if (countryFilter.trim()) qs.set('country', countryFilter.trim());
      if (search.trim()) qs.set('search', search.trim());
      if (includeArchived) qs.set('includeArchived', 'true');

      const [res, staffList] = await Promise.all([
        api.requestPaginated<AdminBuyerDto[]>(`/admin/crm/buyers?${qs.toString()}`, {
          cache: 'no-store',
        }),
        api.request<CrmStaffMemberDto[]>('/admin/crm/staff', { cache: 'no-store' }),
      ]);
      setBuyers(res.data);
      const meta = (res.meta ?? {}) as { total?: number };
      setTotalCount(meta.total ?? res.data.length);
      setStaff(staffList);
    } catch (err) {
      pushToast({
        title: 'Failed to load buyers',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch buyer directory',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [classificationFilter, countryFilter, includeArchived, pushToast, search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function submitCreateBuyer(confirmDuplicate = false) {
    setSaving(true);
    if (!confirmDuplicate) setDuplicateWarning(null);
    try {
      const api = createApiClient();
      const splitList = (raw: string) =>
        raw
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);

      const created = await api.request<AdminBuyerDto>('/admin/crm/buyers', {
        method: 'POST',
        body: JSON.stringify({
          companyName: form.companyName,
          country: form.country,
          region: form.region.trim() || undefined,
          city: form.city.trim() || undefined,
          primaryEmail: form.primaryEmail,
          phone: form.phone.trim() || undefined,
          website: form.website.trim() || undefined,
          businessType: form.businessType.trim() || undefined,
          classification: form.classification,
          productInterests: splitList(form.productInterestsText),
          preferredPackaging: splitList(form.preferredPackagingText),
          destinationPorts: splitList(form.destinationPortsText),
          communicationPreference: form.communicationPreference,
          preferredIncoterms: form.preferredIncoterms,
          preferredCurrency: form.preferredCurrency,
          onboardingStatus: form.onboardingStatus,
          accountOwnerId: form.accountOwnerId || null,
          contacts: form.primaryContactName.trim()
            ? [
                {
                  name: form.primaryContactName.trim(),
                  role: form.primaryContactRole.trim() || 'Primary Contact',
                  email: form.primaryEmail,
                  phone: form.phone.trim() || undefined,
                  isPrimary: true,
                },
              ]
            : [],
          confirmCreateDespiteMatch: confirmDuplicate,
        }),
      });
      pushToast({
        title: 'Buyer Created',
        message: `${created.companyName} saved to Buyer CRM.`,
        tone: 'success',
      });
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        err.status === 409 &&
        (err.code === 'POTENTIAL_DUPLICATE_BUYER' || err.code === 'BUYER_EMAIL_EXISTS')
      ) {
        setDuplicateWarning({
          message: err.message,
          details: err.details ?? [],
        });
      } else {
        pushToast({
          title: 'Failed to create buyer',
          message: err instanceof ApiClientError ? err.message : 'Check required buyer fields',
          tone: 'error',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitCreateBuyer(false);
  }

  async function handleExport(format: 'csv' | 'xlsx') {
    setExporting(format);
    try {
      await downloadAdminCrmFile(
        `/admin/crm/buyers/export?format=${format}`,
        `jd-buyers.${format}`,
      );
      pushToast({
        title: 'Buyer Export Ready',
        message: `Downloaded buyers (.${format})`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Export Failed',
        message: err instanceof Error ? err.message : 'Unable to export buyers',
        tone: 'error',
      });
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">Buyer CRM Directory</h1>
            <Badge tone="navy">{totalCount} Profiles</Badge>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            Maintain international buyer companies, destination ports, packaging preferences,
            communication logs, private KYC documents, and commercial timelines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exporting !== null}
                onClick={() => handleExport('csv')}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exporting !== null}
                onClick={() => handleExport('xlsx')}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Excel (.xlsx)</span>
              </Button>
            </>
          ) : null}

          {canWrite ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setDuplicateWarning(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              <span>New Buyer Profile</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search buyers"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, email, country, city..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by buyer status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="lead">Lead</option>
            <option value="invited">Invited</option>
            <option value="suspended">Suspended</option>
          </Select>

          <Select
            aria-label="Filter by classification"
            value={classificationFilter}
            onChange={(e) => setClassificationFilter(e.target.value)}
          >
            <option value="all">All Classifications</option>
            {BUYER_CLASSIFICATIONS.map((c) => (
              <option key={c} value={c}>
                {CLASSIFICATION_LABELS[c]}
              </option>
            ))}
          </Select>

          <div className="flex items-center gap-3">
            <Input
              aria-label="Filter by country"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              placeholder="Country"
            />
            <label className="flex shrink-0 items-center gap-1.5 text-xs text-jd-ink">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
              <span>Archived</span>
            </label>
          </div>
        </CardContent>
      </Card>

      {loading && buyers.length === 0 ? (
        <LoadingState label="Loading buyers from MongoDB..." />
      ) : buyers.length === 0 ? (
        <EmptyState
          title="No buyer profiles match filters"
          description="Create a buyer profile or convert an incoming enquiry lead."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-jd-bg/60 text-xs font-bold text-jd-navy uppercase">
                  <th className="px-4 py-3">Company &amp; Market</th>
                  <th className="px-4 py-3">Contact Details</th>
                  <th className="px-4 py-3">Commercial Profile</th>
                  <th className="px-4 py-3">Owner &amp; Status</th>
                  <th className="px-4 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {buyers.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 align-top">
                      <Link
                        href={`/crm/buyers/${b.id}`}
                        className="font-bold text-jd-navy hover:text-jd-blue hover:underline"
                      >
                        {b.companyName}
                      </Link>
                      <p className="text-xs text-jd-ink/75">
                        {[b.city, b.region, b.country].filter(Boolean).join(', ')}
                      </p>
                      {b.classification ? (
                        <Badge tone="neutral" className="mt-1 text-[10px]">
                          {CLASSIFICATION_LABELS[b.classification]}
                        </Badge>
                      ) : null}
                    </td>

                    <td className="px-4 py-3.5 align-top text-xs">
                      <p className="font-medium text-jd-navy">{b.primaryEmail}</p>
                      <p className="text-jd-ink/75">{b.phone ?? '—'}</p>
                      <p className="text-jd-ink/60">
                        Prefers: <span className="uppercase">{b.communicationPreference}</span>
                      </p>
                    </td>

                    <td className="px-4 py-3.5 align-top text-xs">
                      <p className="font-medium text-jd-navy">
                        {b.productInterests.slice(0, 2).join(', ') || 'General Commodities'}
                      </p>
                      <p className="text-jd-ink/70">
                        {b.preferredIncoterms ? `${b.preferredIncoterms} • ` : ''}
                        {b.preferredCurrency}
                        {b.destinationPorts.length > 0
                          ? ` • Ports: ${b.destinationPorts.join(', ')}`
                          : ''}
                      </p>
                    </td>

                    <td className="space-y-1 px-4 py-3.5 align-top text-xs">
                      <div>
                        <Badge tone={ONBOARDING_TONES[b.onboardingStatus]}>
                          {b.onboardingStatus.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-jd-ink/75">
                        Owner: {b.accountOwner?.fullName ?? 'Unassigned'}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-right align-top">
                      <Link href={`/crm/buyers/${b.id}`}>
                        <Button size="sm" variant="outline">
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open 360°</span>
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Buyer Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Buyer Profile"
        description="Add an international or domestic B2B buyer with duplicate verification safeguards."
        className="max-w-3xl"
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="b-company" label="Company Name" required>
              <Input
                id="b-company"
                required
                value={form.companyName}
                onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                placeholder="Gulf Horizon Foodstuff Trading LLC"
              />
            </FormField>
            <FormField id="b-email" label="Primary Company Email" required>
              <Input
                id="b-email"
                type="email"
                required
                value={form.primaryEmail}
                onChange={(e) => setForm((f) => ({ ...f, primaryEmail: e.target.value }))}
                placeholder="imports@gulfhorizon.ae"
              />
            </FormField>
            <FormField id="b-country" label="Country" required>
              <Input
                id="b-country"
                required
                value={form.country}
                onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                placeholder="UAE"
              />
            </FormField>
            <FormField id="b-phone" label="Phone / WhatsApp">
              <Input
                id="b-phone"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+971 50 000 0000"
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="b-region" label="Region (e.g. GCC, MENA)">
              <Input
                id="b-region"
                value={form.region}
                onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
              />
            </FormField>
            <FormField id="b-city" label="City">
              <Input
                id="b-city"
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              />
            </FormField>
            <FormField id="b-class" label="Classification">
              <Select
                id="b-class"
                value={form.classification}
                onChange={(e) =>
                  setForm((f) => ({ ...f, classification: e.target.value as BuyerClassification }))
                }
              >
                {BUYER_CLASSIFICATIONS.map((c) => (
                  <option key={c} value={c}>
                    {CLASSIFICATION_LABELS[c]}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="b-contact-name" label="Primary Contact Person">
              <Input
                id="b-contact-name"
                value={form.primaryContactName}
                onChange={(e) => setForm((f) => ({ ...f, primaryContactName: e.target.value }))}
                placeholder="Tariq Al Mansoor"
              />
            </FormField>
            <FormField id="b-incoterm" label="Preferred Incoterm">
              <Select
                id="b-incoterm"
                value={form.preferredIncoterms}
                onChange={(e) =>
                  setForm((f) => ({ ...f, preferredIncoterms: e.target.value as IncotermCode }))
                }
              >
                {INCOTERMS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="b-currency" label="Currency">
              <Select
                id="b-currency"
                value={form.preferredCurrency}
                onChange={(e) =>
                  setForm((f) => ({ ...f, preferredCurrency: e.target.value as CurrencyCode }))
                }
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="b-interests" label="Product Interests (comma-separated)">
              <Input
                id="b-interests"
                value={form.productInterestsText}
                onChange={(e) => setForm((f) => ({ ...f, productInterestsText: e.target.value }))}
              />
            </FormField>
            <FormField id="b-ports" label="Destination Ports (comma-separated)">
              <Input
                id="b-ports"
                value={form.destinationPortsText}
                onChange={(e) => setForm((f) => ({ ...f, destinationPortsText: e.target.value }))}
                placeholder="Jebel Ali, Dammam"
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="b-owner" label="Account Owner">
              <Select
                id="b-owner"
                value={form.accountOwnerId}
                onChange={(e) => setForm((f) => ({ ...f, accountOwnerId: e.target.value }))}
              >
                <option value="">Unassigned</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="b-status" label="Onboarding Status">
              <Select
                id="b-status"
                value={form.onboardingStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    onboardingStatus: e.target.value as 'lead' | 'invited' | 'active' | 'suspended',
                  }))
                }
              >
                <option value="active">Active</option>
                <option value="lead">Lead</option>
                <option value="invited">Invited</option>
                <option value="suspended">Suspended</option>
              </Select>
            </FormField>
          </div>

          {duplicateWarning ? (
            <div
              role="alert"
              className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-bold">{duplicateWarning.message}</p>
                  <ul className="mt-1 space-y-1">
                    {duplicateWarning.details.map((d, i) => (
                      <li key={i}>
                        {d.field && /^[0-9a-fA-F]{24}$/.test(d.field) ? (
                          <Link
                            href={`/crm/buyers/${d.field}`}
                            className="font-semibold text-jd-blue underline"
                          >
                            {d.message}
                          </Link>
                        ) : (
                          d.message
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={saving}
                onClick={() => submitCreateBuyer(true)}
              >
                Confirm &amp; Create Separate Buyer Record Anyway
              </Button>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Create Buyer Profile'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

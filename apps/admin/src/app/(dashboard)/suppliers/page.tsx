'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ExternalLink, Factory, Plus, Search, ShieldCheck } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  PERMISSIONS,
  SUPPLIER_BUSINESS_TYPES,
  SUPPLIER_VERIFIED_STATUSES,
  type SupplierBusinessType,
  type SupplierDto,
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
  Textarea,
  useToast,
} from '@jd/ui';
import { useAdminAuth } from '@/lib/auth-context';
import { formatDateShort } from '@/lib/crm-types';
import {
  SUPPLIER_BUSINESS_TYPE_LABELS,
  SUPPLIER_VERIFIED_LABELS,
  SUPPLIER_VERIFIED_TONES,
} from '@/lib/procurement-types';

export default function AdminSuppliersPage() {
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();
  const canWrite = hasPermission(PERMISSIONS.SUPPLIERS_WRITE);

  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [verifiedStatus, setVerifiedStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [active, setActive] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [businessType, setBusinessType] = useState<SupplierBusinessType>('mill');
  const [location, setLocation] = useState('');
  const [stateName, setStateName] = useState('');
  const [country, setCountry] = useState('India');
  const [region, setRegion] = useState('');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [categories, setCategories] = useState<Array<'rice' | 'soybean' | 'other'>>(['rice']);
  const [productsText, setProductsText] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('Export Sales / Mill Manager');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [notes, setNotes] = useState('');

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const qs = new URLSearchParams({ limit: '50' });
      if (verifiedStatus !== 'all') qs.set('verifiedStatus', verifiedStatus);
      if (category !== 'all') qs.set('category', category);
      if (active !== 'all') qs.set('active', active);
      if (search.trim()) qs.set('search', search.trim());

      const res = await api.requestPaginated<SupplierDto[]>(`/admin/suppliers?${qs.toString()}`, {
        cache: 'no-store',
      });
      setSuppliers(res.data);
      const meta = (res.meta ?? {}) as { total?: number };
      setTotal(meta.total ?? res.data.length);
    } catch (err) {
      pushToast({
        title: 'Failed to load suppliers',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch suppliers',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [active, category, pushToast, search, verifiedStatus]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  function toggleCategory(cat: 'rice' | 'soybean' | 'other') {
    setCategories((prev) => {
      if (prev.includes(cat)) {
        return prev.length > 1 ? prev.filter((item) => item !== cat) : prev;
      }
      return [...prev, cat];
    });
  }

  async function handleCreateSupplier(e: FormEvent) {
    e.preventDefault();
    if (!companyName.trim() || !location.trim() || !stateName.trim()) return;
    setSaving(true);
    try {
      const api = createApiClient();
      const contacts = contactName.trim() && contactPhone.trim()
        ? [
            {
              name: contactName.trim(),
              role: contactRole.trim() || undefined,
              phone: contactPhone.trim(),
              email: contactEmail.trim() || undefined,
              isPrimary: true,
            },
          ]
        : [];
      const productsSupplied = productsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await api.request<SupplierDto>('/admin/suppliers', {
        method: 'POST',
        body: JSON.stringify({
          companyName: companyName.trim(),
          businessType,
          location: location.trim(),
          state: stateName.trim(),
          country: country.trim() || 'India',
          region: region.trim() || undefined,
          address: address.trim() || undefined,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          website: website.trim() || undefined,
          productCategories: categories,
          productsSupplied,
          contacts,
          isActive: true,
          notes: notes.trim() || undefined,
        }),
      });
      pushToast({
        title: 'Supplier profile created',
        message: 'Saved in Pending Verification status until explicitly verified.',
        tone: 'success',
      });
      setCreateOpen(false);
      setCompanyName('');
      setLocation('');
      setStateName('');
      setEmail('');
      setPhone('');
      setContactName('');
      setContactPhone('');
      setContactEmail('');
      setProductsText('');
      setNotes('');
      await loadSuppliers();
    } catch (err) {
      pushToast({
        title: 'Failed to create supplier',
        message: err instanceof ApiClientError ? err.message : 'Check input values',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-jd-navy">Suppliers &amp; Source Catalogue</h1>
          <p className="mt-1 text-sm text-jd-ink/75">
            {total} registered sourcing partner{total === 1 ? '' : 's'} for Rice &amp; Soybean
            procurement. Verification requires explicit authorized review.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/procurement">
            <Button variant="outline" size="sm">
              Procurement Dashboard
            </Button>
          </Link>
          {canWrite ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add Supplier
            </Button>
          ) : null}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search suppliers"
              placeholder="Search code, company, city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            aria-label="Filter verification status"
            value={verifiedStatus}
            onChange={(e) => setVerifiedStatus(e.target.value)}
          >
            <option value="all">All Verification Statuses</option>
            {SUPPLIER_VERIFIED_STATUSES.map((st) => (
              <option key={st} value={st}>
                {SUPPLIER_VERIFIED_LABELS[st]}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter commodity category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All Commodities</option>
            <option value="rice">Rice Suppliers</option>
            <option value="soybean">Soybean Suppliers</option>
            <option value="other">Other Commodities</option>
          </Select>
          <Select
            aria-label="Filter active status"
            value={active}
            onChange={(e) => setActive(e.target.value)}
          >
            <option value="all">Active &amp; Inactive</option>
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState message="Loading JD Enterprises supplier directory..." />
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={<Factory className="h-6 w-6" />}
          title="No suppliers match your filters"
          description="Register an Indian Rice mill, Soybean processing unit, or FPO aggregator to start sourcing."
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Type &amp; Location</th>
                  <th className="px-4 py-3">Commodities</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Added</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {suppliers.map((sup) => (
                  <tr key={sup.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link
                        href={`/suppliers/${sup.id}`}
                        className="font-semibold text-jd-navy hover:text-jd-blue hover:underline"
                      >
                        {sup.companyName}
                      </Link>
                      <div className="mt-0.5 text-xs font-medium text-slate-500">
                        {sup.supplierCode}
                        {sup.contacts[0] ? ` • ${sup.contacts[0].name}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div className="font-medium">
                        {SUPPLIER_BUSINESS_TYPE_LABELS[sup.businessType]}
                      </div>
                      <div className="text-xs text-slate-500">
                        {sup.location}, {sup.state}, {sup.country}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {sup.productCategories.map((cat) => (
                          <Badge key={cat} tone={cat === 'rice' ? 'blue' : 'gold'}>
                            {cat.toUpperCase()}
                          </Badge>
                        ))}
                      </div>
                      {sup.productsSupplied.length > 0 ? (
                        <div className="mt-1 max-w-[220px] truncate text-xs text-slate-500">
                          {sup.productsSupplied.join(', ')}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={SUPPLIER_VERIFIED_TONES[sup.verifiedStatus]}>
                        {SUPPLIER_VERIFIED_LABELS[sup.verifiedStatus]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={sup.isActive ? 'success' : 'default'}>
                        {sup.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatDateShort(sup.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/suppliers/${sup.id}`}>
                        <Button size="sm" variant="outline">
                          Manage <ExternalLink className="ml-1 h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register Sourcing Supplier"
        description="Unverified suppliers remain in Pending Verification until authorized staff inspect and approve their credentials."
        className="max-w-2xl"
      >
        <form onSubmit={handleCreateSupplier} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <ShieldCheck className="mr-1.5 inline h-4 w-4 text-amber-700" />
            New profiles are automatically created as <strong>Pending Verification</strong>. No
            compliance credentials are fabricated or pre-approved.
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="sup-name" label="Company / Mill Name" required>
              <Input
                id="sup-name"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Malwa Agri Processing Mills"
                required
              />
            </FormField>
            <FormField id="sup-type" label="Business Type" required>
              <Select
                id="sup-type"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as SupplierBusinessType)}
              >
                {SUPPLIER_BUSINESS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {SUPPLIER_BUSINESS_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="sup-loc" label="City / Mandi" required>
              <Input
                id="sup-loc"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Raisen"
                required
              />
            </FormField>
            <FormField id="sup-state" label="State / Province" required>
              <Input
                id="sup-state"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="Madhya Pradesh"
                required
              />
            </FormField>
            <FormField id="sup-country" label="Country" required>
              <Input
                id="sup-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="sup-email" label="Company Email">
              <Input
                id="sup-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="trade@supplier-example.in"
              />
            </FormField>
            <FormField id="sup-phone" label="Company Phone">
              <Input
                id="sup-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 755 000 0000"
              />
            </FormField>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-jd-navy">
              Supply Categories *
            </p>
            <div className="flex flex-wrap gap-3">
              {(['rice', 'soybean', 'other'] as const).map((cat) => (
                <label
                  key={cat}
                  className="flex cursor-pointer items-center gap-2 rounded border border-slate-200 px-3 py-1.5 text-xs font-medium text-jd-ink"
                >
                  <input
                    type="checkbox"
                    checked={categories.includes(cat)}
                    onChange={() => toggleCategory(cat)}
                  />
                  <span>{cat.toUpperCase()}</span>
                </label>
              ))}
            </div>
          </div>

          <FormField
            id="sup-products"
            label="Key Products Supplied (comma-separated)"
          >
            <Input
              id="sup-products"
              value={productsText}
              onChange={(e) => setProductsText(e.target.value)}
              placeholder="1121 Basmati Sella, Non-GMO Yellow Soybean"
            />
          </FormField>

          <div className="grid gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2">
            <FormField id="sup-cname" label="Primary Contact Name">
              <Input
                id="sup-cname"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Rajesh Verma"
              />
            </FormField>
            <FormField id="sup-crole" label="Contact Role">
              <Input
                id="sup-crole"
                value={contactRole}
                onChange={(e) => setContactRole(e.target.value)}
              />
            </FormField>
            <FormField id="sup-cphone" label="Contact Phone">
              <Input
                id="sup-cphone"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98260 00001"
              />
            </FormField>
            <FormField id="sup-cemail" label="Contact Email">
              <Input
                id="sup-cemail"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
            </FormField>
          </div>

          <FormField id="sup-address" label="Full Mill / Office Address">
            <Input
              id="sup-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="sup-region" label="Sourcing Belt / Region">
              <Input
                id="sup-region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="Central India / Malwa Plateau"
              />
            </FormField>
            <FormField id="sup-web" label="Website (optional)">
              <Input
                id="sup-web"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://"
              />
            </FormField>
          </div>

          <FormField id="sup-notes" label="Internal Notes">
            <Textarea
              id="sup-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Registering...' : 'Save Supplier Profile'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

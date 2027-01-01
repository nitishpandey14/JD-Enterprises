'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Archive,
  ArrowLeft,
  Building2,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Mail,
  MessageSquarePlus,
  Paperclip,
  Plus,
  Save,
  Trash2,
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
  CardHeader,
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
import {
  CLASSIFICATION_LABELS,
  downloadAdminCrmFile,
  formatDateShort,
  formatDateTime,
  ONBOARDING_TONES,
  type AdminBuyerDetailDto,
  type BuyerContactDto,
  type CrmStaffMemberDto,
} from '@/lib/crm-types';
import { CrmTimelineView } from '@/components/crm/CrmTimelineView';

export default function BuyerDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const buyerId = String(params.id);
  const canWrite = hasPermission(PERMISSIONS.BUYERS_WRITE);
  const canDelete = hasPermission(PERMISSIONS.BUYERS_DELETE);
  const canManageUsers = hasPermission(PERMISSIONS.USERS_MANAGE);
  const canWriteRfqs = hasPermission(PERMISSIONS.RFQS_WRITE);
  const canWriteQuotes = hasPermission(PERMISSIONS.QUOTATIONS_WRITE);

  const [detail, setDetail] = useState<AdminBuyerDetailDto | null>(null);
  const [staff, setStaff] = useState<CrmStaffMemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    companyName: '',
    country: '',
    region: '',
    city: '',
    address: '',
    primaryEmail: '',
    phone: '',
    website: '',
    businessType: '',
    classification: 'importer' as BuyerClassification,
    productInterestsText: '',
    preferredPackagingText: '',
    destinationPortsText: '',
    communicationPreference: 'email' as 'email' | 'phone' | 'whatsapp',
    preferredIncoterms: 'CIF' as IncotermCode,
    preferredCurrency: 'USD' as CurrencyCode,
    onboardingStatus: 'active' as 'lead' | 'invited' | 'active' | 'suspended',
    accountOwnerId: '',
  });
  const [contacts, setContacts] = useState<BuyerContactDto[]>([]);
  const [newContact, setNewContact] = useState<BuyerContactDto>({
    name: '',
    role: '',
    email: '',
    phone: '',
    isPrimary: false,
  });

  const [noteInput, setNoteInput] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  const [commChannel, setCommChannel] = useState<'email' | 'phone' | 'whatsapp' | 'meeting' | 'portal'>('email');
  const [commSummary, setCommSummary] = useState('');
  const [loggingComm, setLoggingComm] = useState(false);

  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<'compliance' | 'commercial_invoice' | 'packing_list' | 'other'>('compliance');
  const [docVisibility, setDocVisibility] = useState<'admin_only' | 'buyer_authorized'>('admin_only');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const docFileRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<'enquiries' | 'quotations' | 'orders'>('enquiries');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [portalEmail, setPortalEmail] = useState('');
  const [portalName, setPortalName] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [provisioningPortal, setProvisioningPortal] = useState(false);

  const hydrate = useCallback((d: AdminBuyerDetailDto) => {
    setDetail(d);
    setForm({
      companyName: d.companyName,
      country: d.country,
      region: d.region ?? '',
      city: d.city ?? '',
      address: d.address ?? '',
      primaryEmail: d.primaryEmail,
      phone: d.phone ?? '',
      website: d.website ?? '',
      businessType: d.businessType ?? '',
      classification: d.classification ?? 'importer',
      productInterestsText: d.productInterests.join(', '),
      preferredPackagingText: d.preferredPackaging.join(', '),
      destinationPortsText: d.destinationPorts.join(', '),
      communicationPreference: d.communicationPreference,
      preferredIncoterms: d.preferredIncoterms ?? 'CIF',
      preferredCurrency: d.preferredCurrency,
      onboardingStatus: d.onboardingStatus,
      accountOwnerId: d.accountOwner?.id ?? '',
    });
    setContacts(d.contacts ?? []);
  }, []);

  const loadBuyer = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const [b, staffList] = await Promise.all([
        api.request<AdminBuyerDetailDto>(`/admin/crm/buyers/${buyerId}`, { cache: 'no-store' }),
        api.request<CrmStaffMemberDto[]>('/admin/crm/staff', { cache: 'no-store' }),
      ]);
      hydrate(b);
      setStaff(staffList);
    } catch (err) {
      pushToast({
        title: 'Failed to load buyer',
        message: err instanceof ApiClientError ? err.message : 'Unable to fetch buyer profile',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [buyerId, hydrate, pushToast]);

  useEffect(() => {
    loadBuyer();
  }, [loadBuyer]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const splitList = (raw: string) =>
        raw
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);

      const api = createApiClient();
      await api.request(`/admin/crm/buyers/${buyerId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          companyName: form.companyName,
          country: form.country,
          region: form.region.trim() || undefined,
          city: form.city.trim() || undefined,
          address: form.address.trim() || undefined,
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
          contacts,
        }),
      });
      pushToast({ title: 'Buyer Profile Updated', tone: 'success' });
      await loadBuyer();
    } catch (err) {
      pushToast({
        title: 'Update Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save buyer profile',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  function handleAddContactLocal() {
    if (!newContact.name.trim() || !newContact.email.trim()) return;
    setContacts((prev) => [...prev, { ...newContact }]);
    setNewContact({ name: '', role: '', email: '', phone: '', isPrimary: false });
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (noteInput.trim().length < 2) return;
    setAddingNote(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/buyers/${buyerId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteInput.trim() }),
      });
      setNoteInput('');
      pushToast({ title: 'Buyer Note Saved', tone: 'success' });
      await loadBuyer();
    } catch (err) {
      pushToast({
        title: 'Failed to save note',
        message: err instanceof ApiClientError ? err.message : 'Unable to save note',
        tone: 'error',
      });
    } finally {
      setAddingNote(false);
    }
  }

  async function handleLogCommunication(e: FormEvent) {
    e.preventDefault();
    if (commSummary.trim().length < 3) return;
    setLoggingComm(true);
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/buyers/${buyerId}/communications`, {
        method: 'POST',
        body: JSON.stringify({ channel: commChannel, summary: commSummary.trim() }),
      });
      setCommSummary('');
      pushToast({ title: 'Communication Logged', tone: 'success' });
      await loadBuyer();
    } catch (err) {
      pushToast({
        title: 'Failed to log communication',
        message: err instanceof ApiClientError ? err.message : 'Unable to log entry',
        tone: 'error',
      });
    } finally {
      setLoggingComm(false);
    }
  }

  async function handleUploadDocument(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const api = createApiClient();
      const body = new FormData();
      body.append('file', file);
      if (docTitle.trim()) body.append('title', docTitle.trim());
      body.append('category', docCategory);
      body.append('visibility', docVisibility);

      await api.request(`/admin/crm/buyers/${buyerId}/documents`, {
        method: 'POST',
        body,
      });
      setDocTitle('');
      pushToast({
        title: 'Document Stored Securely',
        message: `${file.name} uploaded (${docVisibility})`,
        tone: 'success',
      });
      await loadBuyer();
    } catch (err) {
      pushToast({
        title: 'Upload Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to upload document',
        tone: 'error',
      });
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  }

  async function handleArchive() {
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/buyers/${buyerId}/archive`, { method: 'POST' });
      pushToast({ title: 'Buyer Archived', tone: 'success' });
      await loadBuyer();
    } catch (err) {
      pushToast({
        title: 'Archive Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to archive buyer',
        tone: 'error',
      });
    }
  }

  async function handleProvisionPortal(e: FormEvent) {
    e.preventDefault();
    setProvisioningPortal(true);
    try {
      const api = createApiClient();
      const res = await api.request<{ email: string }>(`/admin/crm/buyers/${buyerId}/portal-account`, {
        method: 'POST',
        body: JSON.stringify({
          email: portalEmail.trim(),
          fullName: portalName.trim(),
          password: portalPassword,
        }),
      });
      pushToast({
        title: 'Buyer Portal Login Activated',
        message: `Buyer user ${res.email} can now sign into Buyer Portal.`,
        tone: 'success',
      });
      setPortalPassword('');
      setPortalOpen(false);
      await loadBuyer();
    } catch (err) {
      pushToast({
        title: 'Provisioning Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to create buyer portal login',
        tone: 'error',
      });
    } finally {
      setProvisioningPortal(false);
    }
  }

  async function handleDelete() {
    try {
      const api = createApiClient();
      await api.request(`/admin/crm/buyers/${buyerId}`, { method: 'DELETE' });
      pushToast({ title: 'Buyer Deleted', tone: 'success' });
      router.push('/crm/buyers');
    } catch (err) {
      pushToast({
        title: 'Delete Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to delete buyer',
        tone: 'error',
      });
      setConfirmDeleteOpen(false);
    }
  }

  if (loading && !detail) {
    return <LoadingState label="Loading buyer 360° profile..." />;
  }

  if (!detail) {
    return (
      <EmptyState
        title="Buyer not found"
        description="The requested buyer profile does not exist."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/crm/buyers"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Buyers Directory</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <Building2 className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-bold text-jd-navy">{detail.companyName}</h1>
            <Badge tone={ONBOARDING_TONES[detail.onboardingStatus]}>
              {detail.onboardingStatus.toUpperCase()}
            </Badge>
            {detail.archivedAt ? <Badge tone="neutral">ARCHIVED</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            {detail.country} &bull; {detail.primaryEmail}
            {detail.accountOwner ? ` • Owner: ${detail.accountOwner.fullName}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canWriteRfqs ? (
            <Link href={`/rfqs/new?buyerId=${buyerId}`}>
              <Button variant="outline" size="sm">
                <FileText className="h-4 w-4" />
                <span>New RFQ</span>
              </Button>
            </Link>
          ) : null}
          {canWriteQuotes ? (
            <Link href={`/quotations/new?buyerId=${buyerId}`}>
              <Button variant="primary" size="sm">
                <FileSpreadsheet className="h-4 w-4" />
                <span>New Quotation</span>
              </Button>
            </Link>
          ) : null}
          {canManageUsers && canWrite ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPortalEmail(detail.primaryEmail);
                setPortalName(detail.contacts?.[0]?.name || `${detail.companyName} Trade Desk`);
                setPortalOpen(true);
              }}
            >
              <KeyRound className="h-4 w-4" />
              <span>Activate Portal Login</span>
            </Button>
          ) : null}
          {canDelete && !detail.archivedAt ? (
            <Button variant="outline" size="sm" onClick={handleArchive}>
              <Archive className="h-4 w-4" />
              <span>Archive Buyer</span>
            </Button>
          ) : null}
          {canDelete ? (
            <Button variant="danger" size="sm" onClick={() => setConfirmDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" />
              <span>Delete</span>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Profile Form */}
          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">Buyer Profile &amp; Trade Preferences</span>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="bp-company" label="Company Name" required>
                    <Input
                      id="bp-company"
                      disabled={!canWrite}
                      value={form.companyName}
                      onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                    />
                  </FormField>
                  <FormField id="bp-email" label="Primary Email" required>
                    <Input
                      id="bp-email"
                      type="email"
                      disabled={!canWrite}
                      value={form.primaryEmail}
                      onChange={(e) => setForm((f) => ({ ...f, primaryEmail: e.target.value }))}
                    />
                  </FormField>
                  <FormField id="bp-country" label="Country" required>
                    <Input
                      id="bp-country"
                      disabled={!canWrite}
                      value={form.country}
                      onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                    />
                  </FormField>
                  <FormField id="bp-region" label="Region">
                    <Input
                      id="bp-region"
                      disabled={!canWrite}
                      value={form.region}
                      onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}
                    />
                  </FormField>
                  <FormField id="bp-phone" label="Phone">
                    <Input
                      id="bp-phone"
                      disabled={!canWrite}
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                  </FormField>
                  <FormField id="bp-website" label="Company Website">
                    <Input
                      id="bp-website"
                      disabled={!canWrite}
                      value={form.website}
                      onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
                      placeholder="https://company.com"
                    />
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="bp-class" label="Classification">
                    <Select
                      id="bp-class"
                      disabled={!canWrite}
                      value={form.classification}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          classification: e.target.value as BuyerClassification,
                        }))
                      }
                    >
                      {BUYER_CLASSIFICATIONS.map((c) => (
                        <option key={c} value={c}>
                          {CLASSIFICATION_LABELS[c]}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField id="bp-status" label="Onboarding Status">
                    <Select
                      id="bp-status"
                      disabled={!canWrite}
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
                  <FormField id="bp-owner" label="Account Owner">
                    <Select
                      id="bp-owner"
                      disabled={!canWrite}
                      value={form.accountOwnerId}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, accountOwnerId: e.target.value }))
                      }
                    >
                      <option value="">Unassigned</option>
                      {staff.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="bp-comm" label="Comm Preference">
                    <Select
                      id="bp-comm"
                      disabled={!canWrite}
                      value={form.communicationPreference}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          communicationPreference: e.target.value as 'email' | 'phone' | 'whatsapp',
                        }))
                      }
                    >
                      <option value="email">Email</option>
                      <option value="phone">Phone</option>
                      <option value="whatsapp">WhatsApp</option>
                    </Select>
                  </FormField>
                  <FormField id="bp-inco" label="Preferred Incoterms">
                    <Select
                      id="bp-inco"
                      disabled={!canWrite}
                      value={form.preferredIncoterms}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          preferredIncoterms: e.target.value as IncotermCode,
                        }))
                      }
                    >
                      {INCOTERMS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField id="bp-curr" label="Currency">
                    <Select
                      id="bp-curr"
                      disabled={!canWrite}
                      value={form.preferredCurrency}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          preferredCurrency: e.target.value as CurrencyCode,
                        }))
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

                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField id="bp-interests" label="Product Interests">
                    <Input
                      id="bp-interests"
                      disabled={!canWrite}
                      value={form.productInterestsText}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, productInterestsText: e.target.value }))
                      }
                    />
                  </FormField>
                  <FormField id="bp-pack" label="Preferred Packaging">
                    <Input
                      id="bp-pack"
                      disabled={!canWrite}
                      value={form.preferredPackagingText}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, preferredPackagingText: e.target.value }))
                      }
                    />
                  </FormField>
                  <FormField id="bp-ports" label="Destination Ports">
                    <Input
                      id="bp-ports"
                      disabled={!canWrite}
                      value={form.destinationPortsText}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, destinationPortsText: e.target.value }))
                      }
                    />
                  </FormField>
                </div>

                {/* Contacts Sub-Editor */}
                <div className="space-y-2 rounded-md border border-slate-200 p-3">
                  <p className="text-xs font-bold text-jd-navy uppercase">
                    Contacts ({contacts.length})
                  </p>
                  {contacts.map((c, idx) => (
                    <div
                      key={`${c.email}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded bg-jd-bg/60 px-3 py-1.5 text-xs"
                    >
                      <span>
                        <strong>{c.name}</strong> {c.role ? `(${c.role})` : ''} &bull; {c.email}{' '}
                        {c.phone ? `• ${c.phone}` : ''}
                      </span>
                      {canWrite ? (
                        <button
                          type="button"
                          onClick={() =>
                            setContacts((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-700 hover:underline"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {canWrite ? (
                    <div className="grid gap-2 pt-2 sm:grid-cols-5">
                      <Input
                        placeholder="Contact Name"
                        value={newContact.name}
                        onChange={(e) =>
                          setNewContact((c) => ({ ...c, name: e.target.value }))
                        }
                      />
                      <Input
                        placeholder="Role"
                        value={newContact.role ?? ''}
                        onChange={(e) =>
                          setNewContact((c) => ({ ...c, role: e.target.value }))
                        }
                      />
                      <Input
                        placeholder="Email"
                        value={newContact.email}
                        onChange={(e) =>
                          setNewContact((c) => ({ ...c, email: e.target.value }))
                        }
                      />
                      <Input
                        placeholder="Phone"
                        value={newContact.phone ?? ''}
                        onChange={(e) =>
                          setNewContact((c) => ({ ...c, phone: e.target.value }))
                        }
                      />
                      <Button type="button" size="sm" variant="outline" onClick={handleAddContactLocal}>
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Contact</span>
                      </Button>
                    </div>
                  ) : null}
                </div>

                {canWrite ? (
                  <div className="flex justify-end">
                    <Button type="submit" disabled={saving}>
                      <Save className="h-4 w-4" />
                      <span>{saving ? 'Saving...' : 'Save Buyer Profile'}</span>
                    </Button>
                  </div>
                ) : null}
              </form>
            </CardContent>
          </Card>

          {/* Linked Enquiries / Quotations / Orders History */}
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-jd-navy">Commercial History</span>
              <div className="flex gap-1 rounded-md border border-slate-200 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('enquiries')}
                  className={`rounded px-2.5 py-1 font-semibold ${
                    activeTab === 'enquiries' ? 'bg-jd-navy text-white' : 'text-jd-ink/75'
                  }`}
                >
                  Enquiries ({detail.enquiries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('quotations')}
                  className={`rounded px-2.5 py-1 font-semibold ${
                    activeTab === 'quotations' ? 'bg-jd-navy text-white' : 'text-jd-ink/75'
                  }`}
                >
                  Quotations ({detail.quotations.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className={`rounded px-2.5 py-1 font-semibold ${
                    activeTab === 'orders' ? 'bg-jd-navy text-white' : 'text-jd-ink/75'
                  }`}
                >
                  Orders ({detail.orders.length})
                </button>
              </div>
            </CardHeader>
            <CardContent>
              {activeTab === 'enquiries' ? (
                detail.enquiries.length === 0 ? (
                  <p className="text-sm text-jd-ink/65">No linked enquiries yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.enquiries.map((e) => (
                      <div
                        key={e.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div>
                          <Link
                            href={`/crm/enquiries/${e.id}`}
                            className="font-mono font-bold text-jd-blue hover:underline"
                          >
                            {e.referenceCode}
                          </Link>
                          <span className="ml-2 font-medium text-jd-navy">{e.productInterest}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone="blue">{e.status}</Badge>
                          <span className="text-jd-ink/60">{formatDateShort(e.createdAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : activeTab === 'quotations' ? (
                detail.quotations.length === 0 ? (
                  <p className="text-sm text-jd-ink/65">
                    No quotations created for this buyer yet (Phase 7 workflow).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detail.quotations.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs"
                      >
                        <span className="font-mono font-bold text-jd-navy">{q.quoteNumber}</span>
                        <span>
                          {q.currency} {q.subtotal} &bull; {q.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              ) : detail.orders.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-jd-ink/65">No orders recorded for this buyer yet.</p>
                  {hasPermission(PERMISSIONS.ORDERS_WRITE) ? (
                    <Link href={`/orders/new?buyerId=${detail.id}`}>
                      <Button size="sm" variant="outline">
                        Create Manual Order
                      </Button>
                    </Link>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2">
                  {detail.orders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs"
                    >
                      <Link
                        href={`/orders/${o.id}`}
                        className="font-mono font-bold text-jd-blue hover:underline"
                      >
                        {o.orderNumber}
                      </Link>
                      <span>
                        {o.currency} {o.totalAmount} &bull; {o.orderStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Unified Buyer Activity Timeline */}
          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">
                Unified Buyer Activity Timeline ({detail.timeline.length})
              </span>
            </CardHeader>
            <CardContent>
              <CrmTimelineView events={detail.timeline} />
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Notes, Communication Log, Private Buyer Documents */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <Mail className="h-4 w-4 text-jd-blue" />
                Communication Log ({detail.communicationLogs.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {canWrite ? (
                <form onSubmit={handleLogCommunication} className="space-y-2">
                  <Select
                    aria-label="Communication channel"
                    value={commChannel}
                    onChange={(e) =>
                      setCommChannel(
                        e.target.value as 'email' | 'phone' | 'whatsapp' | 'meeting' | 'portal',
                      )
                    }
                  >
                    <option value="email">Email</option>
                    <option value="phone">Phone Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="meeting">Meeting</option>
                    <option value="portal">Buyer Portal</option>
                  </Select>
                  <Textarea
                    rows={2}
                    value={commSummary}
                    onChange={(e) => setCommSummary(e.target.value)}
                    placeholder="Summary of buyer call or email thread..."
                  />
                  <Button type="submit" size="sm" className="w-full" disabled={loggingComm}>
                    {loggingComm ? 'Logging...' : 'Log Communication'}
                  </Button>
                </form>
              ) : null}

              <div className="space-y-2 text-xs">
                {[...detail.communicationLogs].reverse().map((l, i) => (
                  <div key={`${l.createdAt}-${i}`} className="rounded border border-slate-200 p-2.5">
                    <div className="flex items-center justify-between">
                      <Badge tone="navy" className="text-[10px]">
                        {l.channel.toUpperCase()}
                      </Badge>
                      <span className="text-jd-ink/60">{formatDateTime(l.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-jd-ink">{l.summary}</p>
                    <p className="mt-0.5 text-[11px] text-jd-ink/60">By {l.authorName}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <MessageSquarePlus className="h-4 w-4 text-jd-blue" />
                Buyer Notes ({detail.notes.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {canWrite ? (
                <form onSubmit={handleAddNote} className="space-y-2">
                  <Textarea
                    rows={2}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Internal buyer account notes..."
                  />
                  <Button type="submit" size="sm" variant="outline" className="w-full" disabled={addingNote}>
                    {addingNote ? 'Saving...' : 'Add Buyer Note'}
                  </Button>
                </form>
              ) : null}

              <div className="space-y-2 text-xs">
                {[...detail.notes].reverse().map((n, i) => (
                  <div key={`${n.createdAt}-${i}`} className="rounded bg-jd-bg/60 p-2.5">
                    <div className="flex justify-between text-[11px] text-jd-ink/65">
                      <span className="font-semibold text-jd-navy">{n.authorName}</span>
                      <span>{formatDateTime(n.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-jd-ink">{n.note}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="flex items-center gap-2 font-bold text-jd-navy">
                <Paperclip className="h-4 w-4 text-jd-blue" />
                Buyer Documents ({detail.documents.length})
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              {canWrite ? (
                <div className="space-y-2 rounded border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <Input
                    placeholder="Document title (optional)"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      aria-label="Document category"
                      value={docCategory}
                      onChange={(e) =>
                        setDocCategory(
                          e.target.value as 'compliance' | 'commercial_invoice' | 'packing_list' | 'other',
                        )
                      }
                    >
                      <option value="compliance">KYC / Compliance</option>
                      <option value="commercial_invoice">Commercial</option>
                      <option value="packing_list">Packing List</option>
                      <option value="other">Other</option>
                    </Select>
                    <Select
                      aria-label="Document visibility"
                      value={docVisibility}
                      onChange={(e) =>
                        setDocVisibility(e.target.value as 'admin_only' | 'buyer_authorized')
                      }
                    >
                      <option value="admin_only">Admin Only</option>
                      <option value="buyer_authorized">Buyer Authorized</option>
                    </Select>
                  </div>
                  <input
                    ref={docFileRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
                    className="sr-only"
                    onChange={handleUploadDocument}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full"
                    disabled={uploadingDoc}
                    onClick={() => docFileRef.current?.click()}
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{uploadingDoc ? 'Uploading...' : 'Upload Private Document'}</span>
                  </Button>
                </div>
              ) : null}

              <div className="space-y-2 text-xs">
                {detail.documents.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded border border-slate-200 p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate font-semibold text-jd-navy">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-jd-blue" />
                        <span className="truncate">{d.title}</span>
                      </p>
                      <p className="text-[11px] text-jd-ink/60">
                        {d.visibility === 'buyer_authorized' ? 'Buyer Portal Visible' : 'Admin Only'} &bull;{' '}
                        {d.originalFilename}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        downloadAdminCrmFile(
                          `/admin/crm/documents/${d.id}/download`,
                          d.originalFilename,
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        open={portalOpen}
        onClose={() => setPortalOpen(false)}
        title="Provision Buyer Portal Access"
        description={`Create an isolated B2B Buyer Portal login bound strictly to ${detail.companyName}.`}
      >
        <form onSubmit={handleProvisionPortal} className="space-y-3">
          <FormField id="bp-portal-name" label="Buyer Contact Full Name" required>
            <Input
              id="bp-portal-name"
              required
              value={portalName}
              onChange={(e) => setPortalName(e.target.value)}
            />
          </FormField>
          <FormField id="bp-portal-email" label="Login Email" required>
            <Input
              id="bp-portal-email"
              type="email"
              required
              value={portalEmail}
              onChange={(e) => setPortalEmail(e.target.value)}
            />
          </FormField>
          <FormField id="bp-portal-pass" label="Initial Password (min 8 chars)" required>
            <Input
              id="bp-portal-pass"
              type="password"
              minLength={8}
              required
              value={portalPassword}
              onChange={(e) => setPortalPassword(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPortalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={provisioningPortal}>
              {provisioningPortal ? 'Creating...' : 'Create Buyer Account'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Permanently Delete Buyer Profile?"
        description="Removes the buyer profile permanently from MongoDB. Linked records will remain unlinked."
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmDeleteOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete}>
            Confirm Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}

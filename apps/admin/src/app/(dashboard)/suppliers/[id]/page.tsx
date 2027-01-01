'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  Edit3,
  FilePlus2,
  PackagePlus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  CURRENCIES,
  DOCUMENT_CATEGORIES,
  PERMISSIONS,
  SUPPLIER_BUSINESS_TYPES,
  SUPPLIER_VERIFIED_STATUSES,
  type CurrencyCode,
  type DocumentCategory,
  type SupplierBusinessType,
  type SupplierDto,
  type SupplierProductDto,
  type SupplierVerifiedStatus,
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
import { formatDateShort, formatDateTime } from '@/lib/crm-types';
import { ORDER_DOC_CATEGORY_LABELS } from '@/lib/order-types';
import {
  SUPPLIER_BUSINESS_TYPE_LABELS,
  SUPPLIER_VERIFIED_LABELS,
  SUPPLIER_VERIFIED_TONES,
} from '@/lib/procurement-types';
import { downloadAuthenticatedPdf, formatMoney } from '@/lib/rfq-quotation-types';

export default function AdminSupplierDetailPage() {
  const params = useParams<{ id: string }>();
  const supplierId = String(params.id);
  const { hasPermission } = useAdminAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(PERMISSIONS.SUPPLIERS_WRITE);
  const canVerify = hasPermission(PERMISSIONS.SUPPLIERS_VERIFY);

  const [supplier, setSupplier] = useState<SupplierDto | null>(null);
  const [loading, setLoading] = useState(true);

  const [verifyStatus, setVerifyStatus] = useState<SupplierVerifiedStatus>('verified');
  const [verifyNote, setVerifyNote] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editCompany, setEditCompany] = useState('');
  const [editType, setEditType] = useState<SupplierBusinessType>('mill');
  const [editLocation, setEditLocation] = useState('');
  const [editState, setEditState] = useState('');
  const [editCountry, setEditCountry] = useState('India');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Product catalogue modal
  const [prodOpen, setProdOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<SupplierProductDto | null>(null);
  const [savingProd, setSavingProd] = useState(false);
  const [prodCat, setProdCat] = useState<'rice' | 'soybean' | 'other'>('rice');
  const [prodName, setProdName] = useState('');
  const [prodGrade, setProdGrade] = useState('');
  const [prodSpecs, setProdSpecs] = useState('');
  const [prodQty, setProdQty] = useState('100');
  const [prodUnit, setProdUnit] = useState('MT');
  const [prodPackaging, setProdPackaging] = useState('25kg / 50kg PP Woven Bags');
  const [prodOrigin, setProdOrigin] = useState('Madhya Pradesh, India');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCurrency, setProdCurrency] = useState<CurrencyCode>('INR');

  // Document upload modal
  const [docOpen, setDocOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('supplier_compliance');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const loadSupplier = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const res = await api.request<SupplierDto>(`/admin/suppliers/${supplierId}`, {
        cache: 'no-store',
      });
      setSupplier(res);
      setVerifyStatus(res.verifiedStatus === 'pending' ? 'verified' : res.verifiedStatus);
      setEditCompany(res.companyName);
      setEditType(res.businessType);
      setEditLocation(res.location);
      setEditState(res.state);
      setEditCountry(res.country);
      setEditEmail(res.email ?? '');
      setEditPhone(res.phone ?? '');
      setEditNotes(res.notes ?? '');
    } catch (err) {
      pushToast({
        title: 'Failed to load supplier',
        message: err instanceof ApiClientError ? err.message : 'Unable to load supplier profile',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, supplierId]);

  useEffect(() => {
    loadSupplier();
  }, [loadSupplier]);

  async function handleToggleActive() {
    if (!supplier || !canWrite) return;
    try {
      const api = createApiClient();
      const updated = await api.request<SupplierDto>(`/admin/suppliers/${supplier.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !supplier.isActive }),
      });
      setSupplier(updated);
      pushToast({
        title: updated.isActive ? 'Supplier marked active' : 'Supplier deactivated',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Update failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to toggle status',
        tone: 'error',
      });
    }
  }

  async function handleUpdateProfile(e: FormEvent) {
    e.preventDefault();
    if (!supplier) return;
    setSavingEdit(true);
    try {
      const api = createApiClient();
      const updated = await api.request<SupplierDto>(`/admin/suppliers/${supplier.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          companyName: editCompany.trim(),
          businessType: editType,
          location: editLocation.trim(),
          state: editState.trim(),
          country: editCountry.trim(),
          email: editEmail.trim() || undefined,
          phone: editPhone.trim() || undefined,
          notes: editNotes.trim() || undefined,
        }),
      });
      setSupplier(updated);
      setEditOpen(false);
      pushToast({ title: 'Supplier profile updated', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Profile update failed',
        message: err instanceof ApiClientError ? err.message : 'Invalid fields',
        tone: 'error',
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    if (!supplier || !canVerify) return;
    setVerifying(true);
    try {
      const api = createApiClient();
      const updated = await api.request<SupplierDto>(`/admin/suppliers/${supplier.id}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          verifiedStatus: verifyStatus,
          note: verifyNote.trim() || undefined,
        }),
      });
      setSupplier(updated);
      setVerifyNote('');
      pushToast({
        title: `Verification set to ${SUPPLIER_VERIFIED_LABELS[updated.verifiedStatus]}`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Verification failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to update verification',
        tone: 'error',
      });
    } finally {
      setVerifying(false);
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!supplier || !noteInput.trim()) return;
    setSavingNote(true);
    try {
      const api = createApiClient();
      const updated = await api.request<SupplierDto>(`/admin/suppliers/${supplier.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteInput.trim() }),
      });
      setSupplier(updated);
      setNoteInput('');
      pushToast({ title: 'Internal note added', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Failed to add note',
        message: err instanceof ApiClientError ? err.message : 'Unable to add note',
        tone: 'error',
      });
    } finally {
      setSavingNote(false);
    }
  }

  function openNewProductModal() {
    setEditingProduct(null);
    setProdCat(supplier?.productCategories[0] ?? 'rice');
    setProdName('');
    setProdGrade('');
    setProdSpecs('');
    setProdQty('100');
    setProdUnit('MT');
    setProdPackaging('50kg PP Woven Bags');
    setProdOrigin(`${supplier?.state ?? 'Madhya Pradesh'}, ${supplier?.country ?? 'India'}`);
    setProdPrice('');
    setProdCurrency('INR');
    setProdOpen(true);
  }

  function openEditProductModal(item: SupplierProductDto) {
    setEditingProduct(item);
    setProdCat(item.category);
    setProdName(item.productName);
    setProdGrade(item.grade);
    setProdSpecs(item.specifications ?? '');
    setProdQty(String(item.availableQuantity));
    setProdUnit(item.unit);
    setProdPackaging(item.packaging);
    setProdOrigin(item.origin);
    setProdPrice(String(item.indicativePrice));
    setProdCurrency(item.currency);
    setProdOpen(true);
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    if (!supplier) return;
    setSavingProd(true);
    try {
      const api = createApiClient();
      const payload = {
        category: prodCat,
        productName: prodName.trim(),
        grade: prodGrade.trim(),
        specifications: prodSpecs.trim() || undefined,
        availableQuantity: Number(prodQty),
        unit: prodUnit.trim() || 'MT',
        packaging: prodPackaging.trim(),
        origin: prodOrigin.trim(),
        indicativePrice: Number(prodPrice),
        currency: prodCurrency,
        isActive: true,
      };
      if (editingProduct) {
        await api.request(
          `/admin/suppliers/${supplier.id}/products/${editingProduct.id}`,
          { method: 'PATCH', body: JSON.stringify(payload) },
        );
        pushToast({ title: 'Supplier catalogue item updated', tone: 'success' });
      } else {
        await api.request(`/admin/suppliers/${supplier.id}/products`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast({ title: 'Added item to supplier catalogue', tone: 'success' });
      }
      setProdOpen(false);
      await loadSupplier();
    } catch (err) {
      pushToast({
        title: 'Failed to save catalogue item',
        message: err instanceof ApiClientError ? err.message : 'Check product values',
        tone: 'error',
      });
    } finally {
      setSavingProd(false);
    }
  }

  async function handleDeleteProduct(itemId: string) {
    if (!supplier) return;
    try {
      const api = createApiClient();
      await api.request(`/admin/suppliers/${supplier.id}/products/${itemId}`, {
        method: 'DELETE',
      });
      pushToast({ title: 'Catalogue item removed', tone: 'success' });
      await loadSupplier();
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to delete item',
        tone: 'error',
      });
    }
  }

  async function handleUploadDoc(e: FormEvent) {
    e.preventDefault();
    if (!supplier || !docFile || !docTitle.trim()) return;
    setUploadingDoc(true);
    try {
      const api = createApiClient();
      const form = new FormData();
      form.append('title', docTitle.trim());
      form.append('category', docCategory);
      form.append('file', docFile);

      const updated = await api.request<SupplierDto>(`/admin/suppliers/${supplier.id}/documents`, {
        method: 'POST',
        body: form,
      });
      setSupplier(updated);
      setDocOpen(false);
      setDocTitle('');
      setDocFile(null);
      pushToast({ title: 'Supplier document uploaded', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Upload failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to upload file',
        tone: 'error',
      });
    } finally {
      setUploadingDoc(false);
    }
  }

  if (loading && !supplier) {
    return <LoadingState message="Loading supplier profile..." />;
  }

  if (!supplier) {
    return (
      <EmptyState
        title="Supplier not found"
        description="The requested supplier profile could not be loaded."
      />
    );
  }

  const products = supplier.products ?? [];
  const documents = supplier.documents ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/suppliers"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Suppliers
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-jd-navy">{supplier.companyName}</h1>
            <Badge tone="blue">{supplier.supplierCode}</Badge>
            <Badge tone={SUPPLIER_VERIFIED_TONES[supplier.verifiedStatus]}>
              {SUPPLIER_VERIFIED_LABELS[supplier.verifiedStatus]}
            </Badge>
            <Badge tone={supplier.isActive ? 'success' : 'default'}>
              {supplier.isActive ? 'Active' : 'Inactive'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-jd-ink/75">
            {SUPPLIER_BUSINESS_TYPE_LABELS[supplier.businessType]} &bull; {supplier.location},{' '}
            {supplier.state}, {supplier.country}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                <Edit3 className="mr-1.5 h-3.5 w-3.5" /> Edit Profile
              </Button>
              <Button size="sm" variant="outline" onClick={handleToggleActive}>
                {supplier.isActive ? 'Deactivate' : 'Activate'}
              </Button>
            </>
          ) : null}
          <Link href="/procurement/purchase-orders">
            <Button size="sm">Procurement &amp; POs</Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 columns: Catalogue + Docs + Notes/Activity */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-jd-navy">
                  Supplier Product Catalogue ({products.length})
                </h2>
                <p className="text-xs text-jd-ink/70">
                  Supplied grades, moisture/milling specs, available quantities &amp; indicative pricing.
                </p>
              </div>
              {canWrite ? (
                <Button size="sm" onClick={openNewProductModal}>
                  <PackagePlus className="mr-1.5 h-4 w-4" /> Add Product
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {products.length === 0 ? (
                <p className="py-4 text-sm text-slate-500">
                  No Rice or Soybean catalogue offerings added for this supplier yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2">Commodity / Grade</th>
                        <th className="px-3 py-2">Available</th>
                        <th className="px-3 py-2">Packaging &amp; Origin</th>
                        <th className="px-3 py-2 text-right">Indicative Rate</th>
                        {canWrite ? <th className="px-3 py-2 text-right">Actions</th> : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {products.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-jd-navy">{item.productName}</div>
                            <div className="text-xs text-slate-600">
                              <span className="font-medium uppercase">{item.category}</span> &bull;{' '}
                              {item.grade}
                            </div>
                            {item.specifications ? (
                              <div className="mt-0.5 text-xs text-slate-500">
                                {item.specifications}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-jd-ink">
                            {item.availableQuantity} {item.unit}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600">
                            <div>{item.packaging}</div>
                            <div>Origin: {item.origin}</div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-jd-navy">
                            {formatMoney(item.indicativePrice, item.currency)} / {item.unit}
                          </td>
                          {canWrite ? (
                            <td className="px-3 py-2.5 text-right">
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openEditProductModal(item)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  aria-label={`Delete ${item.productName}`}
                                  onClick={() => handleDeleteProduct(item.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                </Button>
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-jd-navy">
                  Supplier Compliance &amp; Quality Documents ({documents.length})
                </h2>
                <p className="text-xs text-jd-ink/70">
                  Private internal repository for mill inspections, quality certificates, and
                  quotes.
                </p>
              </div>
              {canWrite ? (
                <Button size="sm" variant="outline" onClick={() => setDocOpen(true)}>
                  <FilePlus2 className="mr-1.5 h-4 w-4" /> Upload Document
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {documents.length === 0 ? (
                <p className="py-3 text-sm text-slate-500">No documents uploaded yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {documents.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div>
                        <div className="text-sm font-semibold text-jd-navy">{doc.title}</div>
                        <div className="text-xs text-slate-500">
                          {ORDER_DOC_CATEGORY_LABELS[doc.category as DocumentCategory] ?? doc.category} &bull;{' '}
                          {doc.originalFilename} &bull; {formatDateShort(doc.createdAt)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          downloadAuthenticatedPdf(
                            `/admin/suppliers/${supplier.id}/documents/${doc.id}/download`,
                            doc.originalFilename,
                          )
                        }
                      >
                        <Download className="mr-1 h-3.5 w-3.5" /> Download
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-bold text-jd-navy">Internal Notes &amp; Activity Timeline</h2>
            </CardHeader>
            <CardContent className="space-y-4">
              {canWrite ? (
                <form onSubmit={handleAddNote} className="flex gap-2">
                  <Input
                    aria-label="Add internal supplier note"
                    placeholder="Add mill visit note, credit rating check, or sourcing remark..."
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                  />
                  <Button type="submit" disabled={savingNote || !noteInput.trim()}>
                    {savingNote ? 'Saving...' : 'Add Note'}
                  </Button>
                </form>
              ) : null}

              {supplier.internalNotes.length > 0 ? (
                <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-xs font-bold tracking-wide text-slate-600 uppercase">
                    Saved Notes ({supplier.internalNotes.length})
                  </p>
                  {supplier.internalNotes.map((n, idx) => (
                    <div key={`${n.createdAt}-${idx}`} className="text-sm text-jd-ink">
                      <p>{n.note}</p>
                      <p className="text-xs text-slate-500">
                        {n.authorName} &bull; {formatDateTime(n.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="space-y-2">
                <p className="text-xs font-bold tracking-wide text-slate-600 uppercase">
                  Audit &amp; Activity History
                </p>
                <ul className="space-y-2 border-l-2 border-slate-200 pl-3">
                  {[...supplier.activities].reverse().map((act) => (
                    <li key={act.id} className="text-sm">
                      <p className="font-medium text-jd-navy">{act.summary}</p>
                      <p className="text-xs text-slate-500">
                        {act.actorName ?? 'System'} &bull; {formatDateTime(act.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Profile + Explicit Verification Controls */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <h2 className="flex items-center gap-2 font-bold text-jd-navy">
                <ShieldCheck className="h-4 w-4 text-jd-gold" />
                Supplier Verification Control
              </h2>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Current Verification Status</p>
                <div className="mt-1">
                  <Badge tone={SUPPLIER_VERIFIED_TONES[supplier.verifiedStatus]}>
                    {SUPPLIER_VERIFIED_LABELS[supplier.verifiedStatus]}
                  </Badge>
                </div>
                {supplier.verifiedAt ? (
                  <p className="mt-1 text-xs text-slate-600">
                    Updated by {supplier.verifiedByName ?? 'Admin'} on{' '}
                    {formatDateTime(supplier.verifiedAt)}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-amber-800">
                    Not yet verified. Inspect mill/company credentials before sourcing.
                  </p>
                )}
                {supplier.verificationNote ? (
                  <p className="mt-1 rounded bg-slate-50 p-2 text-xs text-slate-700">
                    {supplier.verificationNote}
                  </p>
                ) : null}
              </div>

              {canVerify ? (
                <form onSubmit={handleVerify} className="space-y-3 border-t border-slate-100 pt-3">
                  <FormField id="verify-status" label="Set Verification Decision">
                    <Select
                      id="verify-status"
                      value={verifyStatus}
                      onChange={(e) => setVerifyStatus(e.target.value as SupplierVerifiedStatus)}
                    >
                      {SUPPLIER_VERIFIED_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {SUPPLIER_VERIFIED_LABELS[s]}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField id="verify-note" label="Inspection / Verification Remark">
                    <Textarea
                      id="verify-note"
                      rows={2}
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                      placeholder="Verified physical mill capacity & sample quality..."
                    />
                  </FormField>
                  <Button type="submit" size="sm" className="w-full" disabled={verifying}>
                    {verifying ? 'Updating...' : 'Record Verification Decision'}
                  </Button>
                </form>
              ) : (
                <p className="text-xs text-slate-500">
                  Requires <code>suppliers:verify</code> permission to change verification status.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="font-bold text-jd-navy">Contact &amp; Location Details</h2>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div>
                <span className="text-xs text-slate-500">Email</span>
                <p className="font-medium text-jd-navy">{supplier.email || '—'}</p>
              </div>
              <div>
                <span className="text-xs text-slate-500">Phone</span>
                <p className="font-medium text-jd-navy">{supplier.phone || '—'}</p>
              </div>
              <div>
                <span className="text-xs text-slate-500">Address / Region</span>
                <p className="text-jd-ink">
                  {supplier.address || `${supplier.location}, ${supplier.state}, ${supplier.country}`}
                  {supplier.region ? ` (${supplier.region})` : ''}
                </p>
              </div>
              {supplier.contacts.length > 0 ? (
                <div className="border-t border-slate-100 pt-2">
                  <p className="mb-1 text-xs font-semibold text-slate-600 uppercase">Contacts</p>
                  {supplier.contacts.map((c, idx) => (
                    <div key={idx} className="mb-2 text-xs">
                      <p className="font-semibold text-jd-navy">
                        {c.name} {c.isPrimary ? '(Primary)' : ''}
                      </p>
                      <p className="text-slate-600">
                        {c.role ? `${c.role} • ` : ''}
                        {c.phone}
                      </p>
                      {c.email ? <p className="text-slate-500">{c.email}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}
              {supplier.notes ? (
                <div className="border-t border-slate-100 pt-2 text-xs text-slate-600">
                  <span className="font-semibold text-jd-navy">Profile Summary:</span>{' '}
                  {supplier.notes}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Edit Supplier Profile Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Supplier Profile"
      >
        <form onSubmit={handleUpdateProfile} className="space-y-3">
          <FormField id="esup-name" label="Company Name" required>
            <Input
              id="esup-name"
              value={editCompany}
              onChange={(e) => setEditCompany(e.target.value)}
              required
            />
          </FormField>
          <FormField id="esup-type" label="Business Type" required>
            <Select
              id="esup-type"
              value={editType}
              onChange={(e) => setEditType(e.target.value as SupplierBusinessType)}
            >
              {SUPPLIER_BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {SUPPLIER_BUSINESS_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="esup-loc" label="City" required>
              <Input
                id="esup-loc"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                required
              />
            </FormField>
            <FormField id="esup-state" label="State" required>
              <Input
                id="esup-state"
                value={editState}
                onChange={(e) => setEditState(e.target.value)}
                required
              />
            </FormField>
            <FormField id="esup-country" label="Country" required>
              <Input
                id="esup-country"
                value={editCountry}
                onChange={(e) => setEditCountry(e.target.value)}
                required
              />
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="esup-email" label="Email">
              <Input
                id="esup-email"
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
              />
            </FormField>
            <FormField id="esup-phone" label="Phone">
              <Input
                id="esup-phone"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
              />
            </FormField>
          </div>
          <FormField id="esup-notes" label="Notes">
            <Textarea
              id="esup-notes"
              rows={2}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingEdit}>
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add/Edit Supplier Catalogue Item Modal */}
      <Modal
        open={prodOpen}
        onClose={() => setProdOpen(false)}
        title={editingProduct ? 'Edit Catalogue Product' : 'Add Supplier Catalogue Product'}
        className="max-w-xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="sp-cat" label="Commodity Category" required>
              <Select
                id="sp-cat"
                value={prodCat}
                onChange={(e) => setProdCat(e.target.value as 'rice' | 'soybean' | 'other')}
              >
                <option value="rice">Rice</option>
                <option value="soybean">Soybean</option>
                <option value="other">Other Commodity</option>
              </Select>
            </FormField>
            <FormField id="sp-name" label="Product Name" required>
              <Input
                id="sp-name"
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="1121 Basmati Golden Sella Rice"
                required
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="sp-grade" label="Grade / Variety" required>
              <Input
                id="sp-grade"
                value={prodGrade}
                onChange={(e) => setProdGrade(e.target.value)}
                placeholder="Sortex Clean Export Grade A"
                required
              />
            </FormField>
            <FormField id="sp-origin" label="Origin Belt" required>
              <Input
                id="sp-origin"
                value={prodOrigin}
                onChange={(e) => setProdOrigin(e.target.value)}
                required
              />
            </FormField>
          </div>

          <FormField id="sp-specs" label="Quality Specifications (moisture, broken %, etc.)">
            <Input
              id="sp-specs"
              value={prodSpecs}
              onChange={(e) => setProdSpecs(e.target.value)}
              placeholder="Max 12.5% moisture, <1% broken, 8.3mm average length"
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="sp-qty" label="Available Qty" required>
              <Input
                id="sp-qty"
                type="number"
                step="0.01"
                value={prodQty}
                onChange={(e) => setProdQty(e.target.value)}
                required
              />
            </FormField>
            <FormField id="sp-unit" label="Unit" required>
              <Input
                id="sp-unit"
                value={prodUnit}
                onChange={(e) => setProdUnit(e.target.value)}
                required
              />
            </FormField>
            <FormField id="sp-pkg" label="Packaging" required>
              <Input
                id="sp-pkg"
                value={prodPackaging}
                onChange={(e) => setProdPackaging(e.target.value)}
                required
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="sp-price" label="Indicative Unit Price" required>
              <Input
                id="sp-price"
                type="number"
                step="0.01"
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                placeholder="64500"
                required
              />
            </FormField>
            <FormField id="sp-curr" label="Currency" required>
              <Select
                id="sp-curr"
                value={prodCurrency}
                onChange={(e) => setProdCurrency(e.target.value as CurrencyCode)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setProdOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingProd}>
              {savingProd ? 'Saving...' : 'Save Catalogue Item'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Supplier Document Upload Modal */}
      <Modal
        open={docOpen}
        onClose={() => setDocOpen(false)}
        title="Upload Supplier Document"
      >
        <form onSubmit={handleUploadDoc} className="space-y-4">
          <FormField id="sdoc-title" label="Document Title" required>
            <Input
              id="sdoc-title"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Mill Quality & Lab Moisture Test Report"
              required
            />
          </FormField>
          <FormField id="sdoc-cat" label="Category" required>
            <Select
              id="sdoc-cat"
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
            >
              {DOCUMENT_CATEGORIES.filter((c) => c !== 'product_image').map((cat) => (
                <option key={cat} value={cat}>
                  {ORDER_DOC_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="sdoc-file" label="File (PDF / Image / XLSX / DOCX)" required>
            <Input
              id="sdoc-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx"
              onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDocOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={uploadingDoc || !docFile}>
              {uploadingDoc ? 'Uploading...' : 'Upload Document'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

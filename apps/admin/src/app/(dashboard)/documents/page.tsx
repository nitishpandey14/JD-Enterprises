'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Download,
  Eye,
  FolderKanban,
  ListChecks,
  Lock,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_CHECKLIST_STATUSES,
  DOCUMENT_VISIBILITIES,
  EXPORT_DOCUMENT_CATEGORIES,
  type DocumentCategory,
  type DocumentChecklistStatus,
  type DocumentVisibility,
  type ExportDocumentCenterItemDto,
  type ShipmentDto,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Select,
  useToast,
} from '@jd/ui';
import {
  CHECKLIST_STATUS_TONES,
  downloadAdminBinary,
  formatBytes,
  formatChecklistStatus,
  formatDateShort,
} from '@/lib/shipment-types';

export default function AdminExportDocumentsVaultPage() {
  const { pushToast } = useToast();
  const [docs, setDocs] = useState<ExportDocumentCenterItemDto[]>([]);
  const [shipments, setShipments] = useState<ShipmentDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState('all');
  const [checklistFilter, setChecklistFilter] = useState('all');

  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>('commercial_invoice');
  const [uploadVisibility, setUploadVisibility] = useState<DocumentVisibility>('buyer_authorized');
  const [uploadShipmentId, setUploadShipmentId] = useState('');
  const [uploadStatus, setUploadStatus] = useState<DocumentChecklistStatus>('verified');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ExportDocumentCenterItemDto | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const params = new URLSearchParams({
        limit: '50',
        category: categoryFilter,
        visibility: visibilityFilter,
        checklistStatus: checklistFilter,
      });
      if (search.trim()) params.set('search', search.trim());

      const [docsRes, shipsRes] = await Promise.all([
        api.requestPaginated<ExportDocumentCenterItemDto[]>(
          `/admin/documents?${params.toString()}`,
          { cache: 'no-store' },
        ),
        api.requestPaginated<ShipmentDto[]>('/admin/shipments?limit=50', { cache: 'no-store' }),
      ]);
      setDocs(docsRes.data);
      setShipments(shipsRes.data);
    } catch (err) {
      pushToast({
        title: 'Failed to load documents',
        message: err instanceof ApiClientError ? err.message : 'Unable to query repository',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, checklistFilter, pushToast, search, visibilityFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!uploadFile) {
      pushToast({ title: 'Choose a file to upload', tone: 'error' });
      return;
    }

    setUploading(true);
    try {
      const api = createApiClient();
      const form = new FormData();
      form.append('file', uploadFile);
      if (uploadTitle.trim()) form.append('title', uploadTitle.trim());
      form.append('category', uploadCategory);
      form.append('visibility', uploadVisibility);
      form.append('checklistStatus', uploadStatus);
      if (uploadShipmentId) form.append('shipmentId', uploadShipmentId);

      await api.request('/admin/documents/upload', {
        method: 'POST',
        body: form,
      });
      pushToast({
        title: 'Export Document Stored Securely',
        message:
          uploadVisibility === 'buyer_authorized'
            ? 'Authorized for buyer portal access.'
            : 'Stored under private Admin-only access.',
        tone: 'success',
      });
      setUploadTitle('');
      setUploadFile(null);
      await loadData();
    } catch (err) {
      pushToast({
        title: 'Upload Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to store file',
        tone: 'error',
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleQuickChecklistUpdate(
    docId: string,
    patch: { checklistStatus?: DocumentChecklistStatus; visibility?: DocumentVisibility },
  ) {
    try {
      const api = createApiClient();
      await api.request(`/admin/documents/${docId}/checklist`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      pushToast({ title: 'Document Compliance Updated', tone: 'success' });
      await loadData();
    } catch (err) {
      pushToast({
        title: 'Update Failed',
        message: err instanceof ApiClientError ? err.message : 'Action rejected',
        tone: 'error',
      });
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    try {
      const api = createApiClient();
      await api.request(`/admin/documents/${deleteTarget.id}`, { method: 'DELETE' });
      pushToast({ title: 'Document Removed', tone: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      pushToast({
        title: 'Delete Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to remove document',
        tone: 'error',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-jd-blue uppercase">
            Private Trade Vault &amp; Buyer Permissions
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-jd-deep">
            <FolderKanban className="h-6 w-6 text-jd-blue" />
            Export Documentation Repository
          </h1>
          <p className="mt-1 text-sm text-jd-muted">
            Upload, verify, and control access permissions for Commercial Invoices, Packing Lists,
            B/Ls, Phytosanitary certificates, and compliance files.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/documents/checklist">
            <Button variant="outline" size="sm">
              <ListChecks className="h-3.5 w-3.5" />
              <span>Configure Export Checklist</span>
            </Button>
          </Link>
          <Link href="/shipments">
            <Button size="sm">View Shipments</Button>
          </Link>
        </div>
      </div>

      {/* Private Upload Panel */}
      <Card surface="dimensional">
        <CardHeader>
          <span className="flex items-center gap-2 font-extrabold text-jd-deep">
            <Upload className="h-4 w-4 text-jd-blue" />
            Upload Export Document (Private Storage)
          </span>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpload} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <FormField id="doc-title" label="Document Title" className="lg:col-span-2">
              <Input
                id="doc-title"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="e.g., Signed Original B/L #9941"
              />
            </FormField>
            <FormField id="doc-cat" label="Category">
              <Select
                id="doc-cat"
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
              >
                {EXPORT_DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {DOCUMENT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="doc-ship" label="Link to Shipment">
              <Select
                id="doc-ship"
                value={uploadShipmentId}
                onChange={(e) => setUploadShipmentId(e.target.value)}
              >
                <option value="">Standalone / Unlinked</option>
                {shipments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shipmentNumber} ({s.order.orderNumber})
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="doc-vis" label="Access Visibility">
              <Select
                id="doc-vis"
                value={uploadVisibility}
                onChange={(e) => setUploadVisibility(e.target.value as DocumentVisibility)}
              >
                <option value="admin_only">Private (Admin Only)</option>
                <option value="buyer_authorized">Share with Buyer Portal</option>
              </Select>
            </FormField>
            <FormField id="doc-status" label="Initial Verification">
              <Select
                id="doc-status"
                value={uploadStatus}
                onChange={(e) => setUploadStatus(e.target.value as DocumentChecklistStatus)}
              >
                {DOCUMENT_CHECKLIST_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {formatChecklistStatus(st)}
                  </option>
                ))}
              </Select>
            </FormField>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-semibold text-jd-deep" htmlFor="doc-file-input">
                Document File (PDF, PNG, JPG, DOCX, XLSX, CSV — Max 10 MB)
              </label>
              <input
                id="doc-file-input"
                type="file"
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setUploadFile(e.target.files?.[0] ?? null)
                }
                className="mt-1.5 block w-full rounded-xl border border-jd-border bg-white px-3 py-2 text-xs text-jd-ink file:mr-3 file:rounded-lg file:border-0 file:bg-jd-ice file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-jd-blue"
              />
            </div>
            <div className="flex items-end sm:col-span-2">
              <Button type="submit" disabled={uploading} className="w-full">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploading ? 'Encrypting & Uploading...' : 'Upload Private Document'}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Filters */}
      <Card surface="dimensional">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-jd-muted" />
            <Input
              aria-label="Search documents"
              placeholder="Search title or filename..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All Categories</option>
            {EXPORT_DOCUMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {DOCUMENT_CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
          <Select value={visibilityFilter} onChange={(e) => setVisibilityFilter(e.target.value)}>
            <option value="all">All Access Scopes</option>
            {DOCUMENT_VISIBILITIES.map((v) => (
              <option key={v} value={v}>
                {v === 'buyer_authorized'
                  ? 'Buyer Authorized'
                  : v === 'admin_only'
                    ? 'Private (Admin Only)'
                    : 'Public'}
              </option>
            ))}
          </Select>
          <Select value={checklistFilter} onChange={(e) => setChecklistFilter(e.target.value)}>
            <option value="all">All Verification States</option>
            {DOCUMENT_CHECKLIST_STATUSES.map((st) => (
              <option key={st} value={st}>
                {formatChecklistStatus(st)}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading export documents vault..." />
      ) : docs.length === 0 ? (
        <EmptyState
          title="No documents found"
          description="Generate PDFs from any Shipment Workbench or upload compliance files above."
        />
      ) : (
        <div className="space-y-3">
          {docs.map((doc) => (
            <Card key={doc.id} surface="dimensional">
              <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-jd-deep">{doc.title}</span>
                    <Badge tone="ice">{DOCUMENT_CATEGORY_LABELS[doc.category]}</Badge>
                    <Badge tone={CHECKLIST_STATUS_TONES[doc.checklistStatus]}>
                      {formatChecklistStatus(doc.checklistStatus)}
                    </Badge>
                    <Badge tone={doc.visibility === 'buyer_authorized' ? 'success' : 'neutral'}>
                      {doc.visibility === 'buyer_authorized' ? (
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" /> Buyer Authorized
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Lock className="h-3 w-3" /> Private Admin Only
                        </span>
                      )}
                    </Badge>
                  </div>
                  <p className="text-xs text-jd-muted">
                    {doc.originalFilename} ({formatBytes(doc.sizeBytes)}) &bull;{' '}
                    {formatDateShort(doc.createdAt)}
                    {doc.shipment ? (
                      <>
                        {' '}
                        &bull; Shipment:{' '}
                        <Link
                          href={`/shipments/${doc.shipment.id}`}
                          className="font-mono font-bold text-jd-blue hover:underline"
                        >
                          {doc.shipment.shipmentNumber}
                        </Link>
                      </>
                    ) : null}
                    {doc.order ? <> &bull; Order: {doc.order.orderNumber}</> : null}
                    {doc.buyer ? <> &bull; {doc.buyer.companyName}</> : null}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      handleQuickChecklistUpdate(doc.id, {
                        visibility:
                          doc.visibility === 'buyer_authorized' ? 'admin_only' : 'buyer_authorized',
                      })
                    }
                  >
                    {doc.visibility === 'buyer_authorized' ? 'Make Private' : 'Share w/ Buyer'}
                  </Button>
                  {doc.checklistStatus !== 'approved' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        handleQuickChecklistUpdate(doc.id, { checklistStatus: 'approved' })
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Approve</span>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadAdminBinary(`/admin/documents/${doc.id}/download`, doc.originalFilename)
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => setDeleteTarget(doc)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Export Document?"
        description={`This will permanently remove "${deleteTarget?.title ?? ''}" from private storage and unlink any shipment checklist references.`}
        confirmLabel="Delete Document"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

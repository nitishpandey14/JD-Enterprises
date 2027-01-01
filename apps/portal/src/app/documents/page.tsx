'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, FolderKanban, Search } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  DOCUMENT_CATEGORY_LABELS,
  EXPORT_DOCUMENT_CATEGORIES,
  type ExportDocumentCenterItemDto,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  LoadingState,
  Select,
  useToast,
} from '@jd/ui';
import { PortalShell } from '@/components/PortalShell';
import { downloadPortalFile, formatBytes, formatDateShort } from '@/lib/portal-types';

function PortalDocumentsContent() {
  const { pushToast } = useToast();
  const [docs, setDocs] = useState<ExportDocumentCenterItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const params = new URLSearchParams({ limit: '50', category });
      if (search.trim()) params.set('search', search.trim());
      const res = await api.requestPaginated<ExportDocumentCenterItemDto[]>(
        `/portal/documents?${params.toString()}`,
        { cache: 'no-store' },
      );
      setDocs(res.data);
    } catch (err) {
      pushToast({
        title: 'Unable to load documents',
        message: err instanceof ApiClientError ? err.message : 'Service unavailable',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [category, pushToast, search]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  return (
    <div className="space-y-6">
      <div className="border-b border-jd-border pb-5">
        <div className="flex items-center gap-2">
          <FolderKanban className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-extrabold text-jd-deep">
            Authorized Trade Document Centre
          </h1>
        </div>
        <p className="mt-1 text-sm text-jd-muted">
          Securely access authorized Commercial Invoices, Packing Lists, Bills of Lading,
          Phytosanitary certificates, and Order Confirmations issued exclusively for your
          organization.
        </p>
      </div>

      <Card surface="dimensional">
        <CardContent className="flex flex-wrap gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-jd-muted" />
            <Input
              aria-label="Search buyer documents"
              placeholder="Search invoice, packing list, certificate..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="w-60">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All Document Types</option>
              {EXPORT_DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {DOCUMENT_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading authorized buyer documents..." />
      ) : docs.length === 0 ? (
        <EmptyState
          title="No authorized documents available"
          description="Documents authorized for your buyer account by JD Enterprises will appear here automatically."
        />
      ) : (
        <div className="space-y-3">
          {docs.map((doc) => (
            <Card key={doc.id} surface="dimensional">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-jd-deep">{doc.title}</span>
                    <Badge tone="ice">{DOCUMENT_CATEGORY_LABELS[doc.category]}</Badge>
                    {doc.shipment ? (
                      <Link href={`/shipments/${doc.shipment.id}`}>
                        <Badge tone="blue">{doc.shipment.shipmentNumber}</Badge>
                      </Link>
                    ) : null}
                    {doc.order ? (
                      <Link href={`/orders/${doc.order.id}`}>
                        <Badge tone="neutral">{doc.order.orderNumber}</Badge>
                      </Link>
                    ) : null}
                  </div>
                  <p className="text-xs text-jd-muted">
                    {doc.originalFilename} &bull; {formatBytes(doc.sizeBytes)} &bull;{' '}
                    {formatDateShort(doc.createdAt)}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadPortalFile(
                      `/portal/documents/${doc.id}/download`,
                      doc.originalFilename,
                    ).catch((err) =>
                      pushToast({
                        title: 'Download Failed',
                        message: err instanceof Error ? err.message : 'Unable to download',
                        tone: 'error',
                      }),
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PortalDocumentsPage() {
  return (
    <PortalShell>
      <PortalDocumentsContent />
    </PortalShell>
  );
}

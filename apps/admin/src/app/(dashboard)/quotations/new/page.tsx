'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, FileSpreadsheet } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import type { QuotationDto, RfqDto } from '@jd/shared';
import { Badge, LoadingState, useToast } from '@jd/ui';
import { QuotationFormBuilder } from '@/components/rfq-quotation/QuotationFormBuilder';

function NewQuotationInner() {
  const router = useRouter();
  const params = useSearchParams();
  const rfqIdParam = params.get('rfqId');
  const buyerIdParam = params.get('buyerId') ?? undefined;
  const { pushToast } = useToast();

  const [rfq, setRfq] = useState<RfqDto | null>(null);
  const [loadingRfq, setLoadingRfq] = useState(Boolean(rfqIdParam));

  useEffect(() => {
    if (!rfqIdParam) {
      setLoadingRfq(false);
      return;
    }
    const api = createApiClient();
    api
      .request<RfqDto>(`/admin/rfqs/${rfqIdParam}`, { cache: 'no-store' })
      .then((data) => setRfq(data))
      .catch((err) => {
        pushToast({
          title: 'Failed to preload RFQ',
          message: err instanceof ApiClientError ? err.message : 'Unable to fetch RFQ',
          tone: 'error',
        });
      })
      .finally(() => setLoadingRfq(false));
  }, [pushToast, rfqIdParam]);

  if (loadingRfq) {
    return <LoadingState label="Loading RFQ details into Quotation Builder..." />;
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <Link
          href={rfq ? `/rfqs/${rfq.id}` : '/quotations'}
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{rfq ? `Back to ${rfq.rfqNumber}` : 'Back to Quotations'}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <FileSpreadsheet className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-bold text-jd-navy">Commercial Quotation Builder</h1>
          {rfq ? <Badge tone="gold">From {rfq.rfqNumber}</Badge> : <Badge tone="blue">Standalone Quote</Badge>}
        </div>
        <p className="mt-1 text-sm text-jd-ink/75">
          Configure commodities, grade tolerances, charges, Incoterms, and payment terms.
          All totals are re-calculated and stored accurately on the backend.
        </p>
      </div>

      <QuotationFormBuilder
        mode="create"
        initialRfq={rfq}
        initialBuyerId={buyerIdParam}
        onSuccess={(saved: QuotationDto) => router.push(`/quotations/${saved.id}`)}
        onCancel={() => router.push('/quotations')}
      />
    </div>
  );
}

export default function NewQuotationPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading Quotation Builder..." />}>
      <NewQuotationInner />
    </Suspense>
  );
}

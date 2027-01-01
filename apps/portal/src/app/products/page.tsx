'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, MapPin, Package, Scale } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import type { PublicProductView } from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  LoadingState,
  useToast,
} from '@jd/ui';
import { PortalShell } from '@/components/PortalShell';

function resolvePortalProductImage(product: PublicProductView): string {
  const raw = product.images[0]?.url || '/assets/images/rice-3d-showcase.jpg';
  if (raw === '/assets/images/rice-export.jpg') return '/assets/images/rice-3d-showcase.jpg';
  if (raw === '/assets/images/soybean-export.jpg') return '/assets/images/soybean-3d-showcase.jpg';
  return raw;
}

function PortalProductsContent() {
  const { pushToast } = useToast();
  const [products, setProducts] = useState<PublicProductView[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const api = createApiClient();
    api
      .request<PublicProductView[]>('/public/products', { cache: 'no-store' })
      .then(setProducts)
      .catch((err) => {
        pushToast({
          title: 'Failed to load export catalogue',
          message: err instanceof ApiClientError ? err.message : 'Unable to fetch products',
          tone: 'error',
        });
      })
      .finally(() => setLoading(false));
  }, [pushToast]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Package className="h-6 w-6 text-jd-blue" />
            <h1 className="text-2xl font-extrabold text-jd-deep">
              JD Enterprises Export Catalogue
            </h1>
          </div>
          <p className="mt-1 text-sm text-jd-muted">
            Select verified Rice &amp; Soybean commodities below to initiate a new Request for
            Quotation directly inside your buyer portal.
          </p>
        </div>
        <Link href="/rfqs/new">
          <Button size="sm">Create Custom RFQ</Button>
        </Link>
      </div>

      {loading ? (
        <LoadingState label="Loading published agricultural commodities..." />
      ) : products.length === 0 ? (
        <EmptyState
          title="No published commodities available"
          description="Contact your JD Enterprises trade representative for custom commodity specifications."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {products.map((product) => (
            <Card key={product.id} surface="dimensional" className="overflow-hidden">
              <div className="aspect-[16/10] w-full overflow-hidden bg-jd-ice p-3 pb-0">
                <img
                  src={resolvePortalProductImage(product)}
                  alt={product.name}
                  className="h-full w-full rounded-t-2xl object-cover"
                />
              </div>
              <CardContent className="space-y-4 p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="ice" className="uppercase">
                    {product.category?.name ?? 'Agricultural Commodity'}
                  </Badge>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-jd-ice px-3 py-1 text-xs font-bold text-jd-deep">
                    <Scale className="h-3.5 w-3.5 text-jd-blue" />
                    MOQ: {product.moq.quantity} {product.moq.unit}
                  </span>
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-jd-deep">{product.name}</h2>
                  <p className="mt-1.5 text-sm text-jd-muted">{product.shortDescription}</p>
                </div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-jd-deep">
                  <MapPin className="h-3.5 w-3.5 text-jd-blue" /> Origin: {product.origin}
                </p>
                <ul className="grid gap-1.5 text-xs text-jd-ink sm:grid-cols-2">
                  {product.grades.slice(0, 4).map((g) => (
                    <li key={g} className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-jd-blue" />
                      <span>{g}</span>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-jd-border/70 pt-4">
                  <Link href="/rfqs/new">
                    <Button size="sm" className="w-full">
                      <span>Request Quote for {product.name}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PortalProductsPage() {
  return (
    <PortalShell>
      <PortalProductsContent />
    </PortalShell>
  );
}

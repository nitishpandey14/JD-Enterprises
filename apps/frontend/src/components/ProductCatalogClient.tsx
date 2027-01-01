'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin, Package, Scale, Search } from 'lucide-react';
import { Badge, Card, CardContent, EmptyState, Input } from '@jd/ui';
import { PUBLIC_PRODUCTS, type PublicProduct } from '@/data/catalog';

function resolveCardImage(product: PublicProduct): string {
  if (product.image === '/assets/images/rice-export.jpg') {
    return '/assets/images/rice-3d-showcase.jpg';
  }
  if (product.image === '/assets/images/soybean-export.jpg') {
    return '/assets/images/soybean-3d-showcase.jpg';
  }
  return product.image;
}

export function ProductCatalogClient({
  products = PUBLIC_PRODUCTS,
}: {
  products?: readonly PublicProduct[];
}) {
  const [category, setCategory] = useState<string>('all');
  const [search, setSearch] = useState('');

  const categoryFilters = useMemo(() => {
    const slugs = new Set<string>(['rice', 'soybean']);
    for (const p of products) {
      if (p.categorySlug) slugs.add(p.categorySlug);
    }
    return ['all', ...Array.from(slugs)];
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((item) => {
      if (category !== 'all' && item.categorySlug !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.shortDescription.toLowerCase().includes(q) ||
        item.grades.some((g) => g.toLowerCase().includes(q)) ||
        item.origin.toLowerCase().includes(q)
      );
    });
  }, [category, search, products]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 rounded-2xl border border-jd-border bg-jd-ice/60 p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter commodities by category">
          {categoryFilters.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-4 py-2 text-xs font-bold tracking-wide uppercase transition-all ${
                category === cat
                  ? 'bg-jd-blue text-white shadow-card'
                  : 'border border-jd-border bg-white text-jd-deep hover:border-jd-sky hover:text-jd-blue'
              }`}
            >
              {cat === 'all' ? 'All Commodities' : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-jd-muted"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search variety, grade, origin..."
            aria-label="Search export commodities"
            className="pl-10"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching export commodities"
          description="Try clearing your search filter or resetting the commodity category to view available export lines."
          action={
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setSearch('');
              }}
              className="rounded-xl bg-jd-blue px-4 py-2 text-xs font-semibold text-white hover:bg-jd-deep"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="grid gap-8 lg:grid-cols-2">
          {filtered.map((product) => (
            <Card key={product.id} surface="dimensional" className="group overflow-hidden">
              <div className="aspect-[16/10] w-full overflow-hidden bg-jd-ice p-3 pb-0">
                <div className="h-full w-full overflow-hidden rounded-t-2xl border border-jd-border/70 bg-white">
                  <img
                    src={resolveCardImage(product)}
                    alt={product.imageAlt}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
              </div>
              <CardContent className="space-y-4 p-6 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="ice" className="uppercase">
                    {product.categorySlug}
                  </Badge>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-jd-ice px-3 py-1 text-xs font-bold text-jd-deep">
                    <Scale className="h-3.5 w-3.5 text-jd-blue" aria-hidden="true" />
                    MOQ: {product.moq.quantity} {product.moq.unit}
                  </span>
                </div>

                <div>
                  <h3 className="text-xl font-extrabold tracking-tight text-jd-deep">
                    {product.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-jd-muted">
                    {product.shortDescription}
                  </p>
                </div>

                <div className="space-y-2 border-t border-jd-border/70 pt-3 text-xs text-jd-ink">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-jd-blue" aria-hidden="true" />
                    <span>
                      <strong className="text-jd-deep">Origin:</strong> {product.origin}
                    </span>
                  </p>
                  <p className="flex items-start gap-2">
                    <Package className="mt-0.5 h-4 w-4 shrink-0 text-jd-blue" aria-hidden="true" />
                    <span>
                      <strong className="text-jd-deep">Grades:</strong>{' '}
                      {product.grades.slice(0, 3).join(' • ')}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <Link
                    href={`/products/${product.slug}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-5 py-2.5 text-sm font-semibold text-white shadow-card transition-colors hover:bg-jd-deep"
                  >
                    <span>View Technical Specs</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={`/request-quote?product=${product.slug}`}
                    className="inline-flex items-center rounded-xl border border-jd-border bg-white px-5 py-2.5 text-sm font-semibold text-jd-deep transition-colors hover:border-jd-sky hover:bg-jd-ice"
                  >
                    Request Quote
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

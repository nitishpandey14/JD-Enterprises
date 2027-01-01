'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, MapPin, Package, Scale, ShieldCheck } from 'lucide-react';
import { Badge, Card, CardContent, Container, DataTable, SectionHeader } from '@jd/ui';
import type { PublicProduct, ProductVarietyOption } from '@/data/catalog';
import { EnquiryForm } from '@/components/EnquiryForm';

export function ProductDetailView({ product }: { product: PublicProduct }) {
  const [selectedVarietyIdx, setSelectedVarietyIdx] = useState(0);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);

  const primaryVisual =
    product.image === '/assets/images/rice-export.jpg'
      ? '/assets/images/rice-3d-showcase.jpg'
      : product.image === '/assets/images/soybean-export.jpg'
        ? '/assets/images/soybean-3d-showcase.jpg'
        : product.image;

  const gallery =
    product.images && product.images.length > 0
      ? product.images
      : [
          { url: primaryVisual, alt: `${product.name} studio showcase`, isPrimary: true },
          ...(primaryVisual !== product.image
            ? [{ url: product.image, alt: product.imageAlt, isPrimary: false }]
            : []),
        ];
  const activeImage = gallery[selectedImageIdx] ?? gallery[0]!;
  const activeVariety = product.varieties[selectedVarietyIdx] ?? product.varieties[0] ?? null;

  return (
    <div>
      {/* Luminous Ice-Blue & White Product Specimen Header */}
      <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-b from-jd-ice/80 via-jd-ice/40 to-white py-14">
        <div className="jd-surface-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <Container className="relative">
          <div className="mb-5 flex flex-wrap items-center gap-2 text-xs font-medium text-jd-muted">
            <Link href="/" className="hover:text-jd-blue">
              Home
            </Link>
            <span>/</span>
            <Link href="/products" className="hover:text-jd-blue">
              Products
            </Link>
            <span>/</span>
            <span className="font-semibold text-jd-blue">{product.name}</span>
          </div>

          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <Badge tone="ice">Export Commodity Specifications</Badge>
              <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-4xl lg:text-5xl">
                {product.name}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-jd-muted sm:text-lg">
                {product.tagline}
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-jd-border bg-white p-4 shadow-card">
                  <div className="flex items-center gap-2 text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    <span>Origin</span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-jd-deep">{product.origin}</p>
                </div>
                <div className="rounded-2xl border border-jd-border bg-white p-4 shadow-card">
                  <div className="flex items-center gap-2 text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                    <Scale className="h-4 w-4" aria-hidden="true" />
                    <span>Minimum Order Quantity</span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-jd-deep">
                    {product.moq.quantity} {product.moq.unit}
                  </p>
                  <p className="mt-0.5 text-xs text-jd-muted">{product.moq.containerNote}</p>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap gap-3">
                <a
                  href="#product-enquiry"
                  className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-5 py-3 text-sm font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 hover:bg-jd-deep"
                >
                  <span>Enquire About This Commodity</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <Link
                  href={`/request-quote?product=${product.slug}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-jd-border bg-white px-5 py-3 text-sm font-semibold text-jd-deep shadow-card transition-colors hover:border-jd-sky hover:bg-jd-ice"
                >
                  <span>Full RFQ Builder</span>
                </Link>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-5">
              <div className="jd-3d-frame overflow-hidden rounded-3xl border border-white bg-white p-2.5">
                <img
                  src={activeImage.url}
                  alt={activeImage.alt}
                  className="aspect-[4/3] w-full rounded-2xl object-cover"
                />
                <div className="flex items-center justify-between px-3 py-3 text-xs text-jd-muted">
                  <span className="font-semibold text-jd-deep">{product.hsCodeNote}</span>
                </div>
              </div>
              {gallery.length > 1 ? (
                <div className="grid grid-cols-4 gap-2.5">
                  {gallery.map((img, i) => (
                    <button
                      key={`${img.url}-${i}`}
                      type="button"
                      onClick={() => setSelectedImageIdx(i)}
                      className={`overflow-hidden rounded-xl border-2 bg-white p-0.5 transition-all ${
                        i === selectedImageIdx
                          ? 'border-jd-blue shadow-card'
                          : 'border-jd-border opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={img.url}
                        alt={img.alt}
                        className="aspect-[4/3] w-full rounded-lg object-cover"
                      />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </Container>
      </section>

      {/* Description & Varieties */}
      <section className="py-16">
        <Container className="space-y-14">
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <SectionHeader
                eyebrow="Commodity Overview"
                title="Grade Profile & Commercial Sourcing"
                description={product.description}
              />

              {product.varieties.length > 0 && activeVariety ? (
                <div className="mt-8">
                  <h3 className="text-xs font-bold tracking-[0.14em] text-jd-blue uppercase">
                    Select Variety / Grade to Inspect Benchmark Parameters
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {product.varieties.map((variety, index) => (
                      <button
                        key={variety.name}
                        type="button"
                        onClick={() => setSelectedVarietyIdx(index)}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                          index === selectedVarietyIdx
                            ? 'border-jd-blue bg-jd-blue text-white shadow-card'
                            : 'border-jd-border bg-white text-jd-deep hover:border-jd-sky hover:bg-jd-ice'
                        }`}
                      >
                        {variety.name}
                      </button>
                    ))}
                  </div>

                  <Card surface="ice" className="mt-4">
                    <CardContent className="space-y-3 p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-base font-extrabold text-jd-deep">
                          {activeVariety.name}
                        </h4>
                        <Badge tone="blue">{activeVariety.grade}</Badge>
                      </div>
                      <p className="text-sm text-jd-muted">{activeVariety.notes}</p>
                      <div className="grid gap-3 border-t border-jd-border pt-3 text-xs sm:grid-cols-3">
                        {activeVariety.grainLength ? (
                          <div>
                            <span className="block font-bold text-jd-deep">Grain Length</span>
                            <span className="text-jd-muted">{activeVariety.grainLength}</span>
                          </div>
                        ) : null}
                        <div>
                          <span className="block font-bold text-jd-deep">Moisture</span>
                          <span className="text-jd-muted">{activeVariety.moistureMax}</span>
                        </div>
                        {activeVariety.brokenMax ? (
                          <div>
                            <span className="block font-bold text-jd-deep">Broken Tolerance</span>
                            <span className="text-jd-muted">{activeVariety.brokenMax}</span>
                          </div>
                        ) : null}
                        {activeVariety.proteinMin ? (
                          <div>
                            <span className="block font-bold text-jd-deep">Protein</span>
                            <span className="text-jd-muted">{activeVariety.proteinMin}</span>
                          </div>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              ) : (
                <div className="mt-6 flex flex-wrap gap-2">
                  {product.grades.map((grade) => (
                    <Badge key={grade} tone="ice">
                      {grade}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-6">
              <Card surface="dimensional">
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-jd-ice text-jd-blue">
                      <Package className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <h3 className="text-base font-extrabold text-jd-deep">
                      Available Export Packaging
                    </h3>
                  </div>
                  <ul className="space-y-2.5 text-sm text-jd-ink">
                    {product.packagingOptions.map((pack) => (
                      <li key={pack} className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-jd-blue"
                          aria-hidden="true"
                        />
                        <span>{pack}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              <Card surface="ice">
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-jd-blue shadow-xs">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <h3 className="text-base font-extrabold text-jd-deep">
                      Pre-Shipment Inspection
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-jd-muted">
                    Lot sampling, moisture testing, and independent third-party survey (SGS /
                    Intertek / Bureau Veritas) supported prior to container sealing.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Standard Specifications Matrix */}
          {product.specifications.length > 0 || product.varieties.length > 0 ? (
            <div>
              <SectionHeader
                eyebrow="Technical Parameters"
                title="Indicative Export Quality Specifications"
                description="Final contractual tolerances are confirmed in the official buyer quotation and sales contract."
              />
              <div className="mt-6 grid gap-8 lg:grid-cols-2 [&>*]:min-w-0">
                {product.specifications.length > 0 ? (
                  <DataTable
                    columns={[
                      {
                        key: 'key',
                        header: 'Parameter',
                        render: (r) => <span className="font-bold text-jd-deep">{r.key}</span>,
                      },
                      { key: 'value', header: 'Export Benchmark', render: (r) => r.value },
                      { key: 'unit', header: 'Basis / Notes', render: (r) => r.unit ?? '—' },
                    ]}
                    rows={product.specifications}
                    keyExtractor={(r) => r.key}
                  />
                ) : null}

                {product.varieties.length > 0 ? (
                  <DataTable<ProductVarietyOption>
                    columns={[
                      {
                        key: 'name',
                        header: 'Variety / Grade',
                        render: (r) => <span className="font-bold text-jd-deep">{r.name}</span>,
                      },
                      { key: 'moisture', header: 'Moisture', render: (r) => r.moistureMax },
                      {
                        key: 'metric',
                        header: product.slug === 'rice' ? 'Broken Max' : 'Protein / Broken',
                        render: (r) => r.brokenMax ?? r.proteinMin ?? '—',
                      },
                    ]}
                    rows={product.varieties}
                    keyExtractor={(r) => r.name}
                  />
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Embedded Product Enquiry Form */}
          <div id="product-enquiry" className="scroll-mt-24 pt-4">
            <EnquiryForm
              mode="product"
              productId={product.id}
              packagingOptions={product.packagingOptions}
              defaultProductInterest={activeVariety ? activeVariety.name : product.name}
              heading={`Request Specification & Pricing — ${product.name}`}
              subheading="Specify your required grade, bag packing, quantity, and destination port for a formal export quotation."
            />
          </div>
        </Container>
      </section>
    </div>
  );
}

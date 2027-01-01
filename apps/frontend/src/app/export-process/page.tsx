import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, FileText, Ship } from 'lucide-react';
import { Badge, Card, CardContent, Container, DataTable, SectionHeader } from '@jd/ui';
import { CmsSectionRenderer } from '@/components/CmsSectionRenderer';
import {
  fetchPublicBootstrap,
  fetchPublicFaqs,
  fetchPublicPage,
  fetchPublicProducts,
} from '@/lib/cms';
import { buildCmsPageMetadata } from '@/lib/page-metadata';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return buildCmsPageMetadata('export-process', {
    title: 'Export Process',
    description:
      'Step-by-step agricultural export workflow, Indian port logistics, container load capacities, and trade documentation.',
  });
}

const timeline = [
  {
    phase: 'Step 01',
    title: 'Buyer RFQ & Commercial Alignment',
    detail:
      'Receive commodity grade, bag packing, quantity, Incoterm (FOB/CIF/CFR), and destination port requirements.',
  },
  {
    phase: 'Step 02',
    title: 'Sample & Quotation Issuance',
    detail:
      'Confirm specification sheet and issue formal quotation with validity window, currency, and payment structure.',
  },
  {
    phase: 'Step 03',
    title: 'Order Confirmation & Procurement',
    detail:
      'Upon acceptance and commercial terms execution, source and allocate mill lots with Sortex cleaning and packing.',
  },
  {
    phase: 'Step 04',
    title: 'Inspection, Stuffing & Customs',
    detail:
      'Conduct moisture/weight inspection, stuffing supervision, phytosanitary/fumigation checks, and Indian customs clearance.',
  },
  {
    phase: 'Step 05',
    title: 'Port Dispatch & Document Release',
    detail:
      'Vessel sails from Nhava Sheva, Mundra, or Pipavav; digital and courier trade documents are released per agreed payment terms.',
  },
] as const;

const containerSpecs = [
  {
    container: "20' Standard FCL (Rice Bagged)",
    payload: '24 – 25 MT',
    notes: '25kg / 50kg PP or Jute bags',
  },
  {
    container: "20' Standard FCL (Soybean Bagged)",
    payload: '21 – 24 MT',
    notes: '50kg PP bags or FIBC jumbo bags',
  },
  {
    container: "40' High-Cube FCL",
    payload: '26 – 28 MT',
    notes: 'Subject to shipping line & port weight limits',
  },
] as const;

const documentChecklist = [
  'Commercial Invoice & Packing List',
  'Bill of Lading (Original / Telex Release)',
  'Certificate of Origin (Chamber / Authorized Agency)',
  'Phytosanitary Certificate',
  'Fumigation Certificate (as required by destination)',
  'Pre-Shipment Weight & Quality Certificate (Third-Party optional)',
] as const;

export default async function ExportProcessPage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('export-process'),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  const cmsPage = pageRes.page;

  return (
    <div>
      <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-b from-jd-ice/80 to-white py-14">
        <div className="jd-surface-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <Container className="relative">
          <Badge tone="ice">Logistics &amp; Trade Execution</Badge>
          <h1 className="mt-4 max-w-3xl text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
            {cmsPage?.pageHeading || 'Export Process & Documentation'}
          </h1>
          <p className="mt-3 max-w-2xl text-base text-jd-muted sm:text-lg">
            {cmsPage?.subheading ||
              'Predictable B2B export execution from initial enquiry to port discharge and trade document delivery.'}
          </p>
        </Container>
      </section>

      <section className="py-16">
        <Container className="space-y-16">
          <div>
            <SectionHeader
              eyebrow="Workflow"
              title="Five-Stage Order Fulfillment"
              description="Each export shipment is tracked through structured milestones visible to buyers in our trade portal."
            />

            <div className="mt-8 grid gap-5 md:grid-cols-5">
              {timeline.map((step) => (
                <Card key={step.phase} surface="dimensional">
                  <CardContent className="space-y-3 p-5">
                    <span className="inline-flex rounded-xl bg-jd-ice px-3 py-1 text-xs font-extrabold text-jd-blue">
                      {step.phase}
                    </span>
                    <h2 className="text-sm font-extrabold text-jd-deep">{step.title}</h2>
                    <p className="text-xs leading-relaxed text-jd-muted">{step.detail}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          <div className="grid gap-8 lg:grid-cols-12 [&>*]:min-w-0">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex items-center gap-2.5 text-jd-deep">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-jd-ice text-jd-blue">
                  <Ship className="h-4 w-4" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-extrabold">Container Load Guidelines</h2>
              </div>
              <DataTable
                columns={[
                  {
                    key: 'container',
                    header: 'Container Type',
                    render: (r) => <span className="font-bold text-jd-deep">{r.container}</span>,
                  },
                  { key: 'payload', header: 'Typical Load', render: (r) => r.payload },
                  { key: 'notes', header: 'Packing Notes', render: (r) => r.notes },
                ]}
                rows={containerSpecs}
                keyExtractor={(r) => r.container}
              />
            </div>

            <Card surface="ice" className="lg:col-span-5">
              <CardContent className="space-y-4 p-6">
                <div className="flex items-center gap-2.5 text-jd-deep">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-jd-blue shadow-xs">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <h2 className="text-lg font-extrabold">Standard Export Documents</h2>
                </div>
                <ul className="space-y-2.5 text-sm text-jd-ink">
                  {documentChecklist.map((doc) => (
                    <li key={doc} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-jd-blue"
                        aria-hidden="true"
                      />
                      <span>{doc}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <Link
                    href="/request-quote"
                    className="inline-flex items-center gap-2 text-sm font-bold text-jd-blue hover:underline"
                  >
                    <span>Discuss Incoterms &amp; Freight</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        </Container>
      </section>

      {cmsPage?.sections.map((section) => (
        <CmsSectionRenderer
          key={section.sectionId}
          section={section}
          products={products}
          faqs={faqs}
          bootstrap={bootstrap}
        />
      ))}
    </div>
  );
}

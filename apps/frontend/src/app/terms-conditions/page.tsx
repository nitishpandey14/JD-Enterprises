import type { Metadata } from 'next';
import { Badge, Card, CardContent, Container } from '@jd/ui';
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
  return buildCmsPageMetadata('terms-conditions', {
    title: 'Terms & Conditions',
    description:
      'Commercial website terms, quotation validity, Incoterms disclaimers, and governing rules for JD Enterprises.',
  });
}

export default async function TermsConditionsPage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('terms-conditions'),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  const cmsPage = pageRes.page;
  const contact = bootstrap.contactAndSocial;

  return (
    <div>
      <section className="border-b border-jd-border bg-gradient-to-b from-jd-ice/80 to-white py-12">
        <Container>
          <Badge tone="ice">Legal &amp; Governance</Badge>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-jd-deep sm:text-4xl">
            {cmsPage?.pageHeading || 'Terms & Conditions'}
          </h1>
          <p className="mt-2 text-sm font-medium text-jd-muted">
            Effective Date: December 2026 &bull; {contact.companyName}, {contact.location}
          </p>
        </Container>
      </section>

      <section className="py-14">
        <Container>
          <div className="grid gap-8 lg:grid-cols-12">
            <aside className="lg:col-span-4">
              <Card surface="ice" className="lg:sticky lg:top-28">
                <CardContent className="space-y-3 p-6 text-xs">
                  <p className="font-bold tracking-wider text-jd-blue uppercase">Clauses</p>
                  <ul className="space-y-2 font-semibold text-jd-deep">
                    <li>1. Indicative Website Information</li>
                    <li>2. Quotations &amp; Incoterms</li>
                    <li>3. Compliance &amp; Buyer Portal Access</li>
                    <li>4. Jurisdiction &amp; Enquiries</li>
                  </ul>
                </CardContent>
              </Card>
            </aside>
            <div className="lg:col-span-8">
              <Card surface="dimensional">
                <CardContent className="space-y-7 p-6 text-sm leading-relaxed text-jd-ink/90 sm:p-9">
                  <div>
                    <h2 className="text-lg font-extrabold text-jd-deep">
                      1. Indicative Website Information
                    </h2>
                    <p className="mt-2 text-jd-muted">
                      Product descriptions, grain parameters, and container loading ranges presented
                      on this website are indicative commercial references. Binding commodity
                      specifications, moisture limits, packaging artwork, pricing, and delivery
                      schedules are governed solely by signed quotations and sales contracts issued
                      by {contact.companyName}.
                    </p>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-jd-deep">
                      2. Quotations &amp; Incoterms
                    </h2>
                    <p className="mt-2 text-jd-muted">
                      All export quotations specify applicable currency, Incoterms (e.g., FOB, CIF,
                      CFR, EXW), validity expiry date, and payment conditions. Market prices for
                      agricultural commodities fluctuate with harvest and freight conditions; expired
                      quotations require formal re-issuance.
                    </p>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-jd-deep">
                      3. Compliance &amp; Buyer Portal Access
                    </h2>
                    <p className="mt-2 text-jd-muted">
                      Buyer portal credentials are issued by invitation only and must remain
                      confidential. Unauthorized access attempts, automated scraping, or misuse of
                      trade documentation are prohibited.
                    </p>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-jd-deep">
                      4. Jurisdiction &amp; Enquiries
                    </h2>
                    <p className="mt-2 text-jd-muted">
                      Unless expressly agreed otherwise in an executed export contract, commercial
                      disputes are subject to applicable Indian law within {contact.location}.
                      Direct questions to{' '}
                      <a
                        href={`mailto:${contact.email}`}
                        className="font-bold text-jd-blue underline"
                      >
                        {contact.email}
                      </a>
                      .
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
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

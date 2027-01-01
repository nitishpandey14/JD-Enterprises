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
  return buildCmsPageMetadata('privacy-policy', {
    title: 'Privacy Policy',
    description:
      'Privacy policy governing enquiries, business contact data, and buyer portal records at JD Enterprises.',
  });
}

export default async function PrivacyPolicyPage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('privacy-policy'),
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
            {cmsPage?.pageHeading || 'Privacy Policy'}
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
                  <p className="font-bold tracking-wider text-jd-blue uppercase">Sections</p>
                  <ul className="space-y-2 font-semibold text-jd-deep">
                    <li>1. Information We Collect</li>
                    <li>2. Purpose &amp; Use of Data</li>
                    <li>3. Document Confidentiality &amp; Security</li>
                    <li>4. Data Requests &amp; Contact</li>
                  </ul>
                </CardContent>
              </Card>
            </aside>
            <div className="lg:col-span-8">
              <Card surface="dimensional">
                <CardContent className="space-y-7 p-6 text-sm leading-relaxed text-jd-ink/90 sm:p-9">
                  <div>
                    <h2 className="text-lg font-extrabold text-jd-deep">
                      1. Information We Collect
                    </h2>
                    <p className="mt-2 text-jd-muted">
                      When you submit a contact request, Request for Quotation (RFQ), or access the
                      invitation-only Buyer Portal, {contact.companyName} collects commercial contact
                      details including company name, representative name, business email address,
                      phone number, destination country/port, and trade enquiry specifications.
                    </p>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-jd-deep">
                      2. Purpose &amp; Use of Data
                    </h2>
                    <p className="mt-2 text-jd-muted">
                      Collected information is used strictly to evaluate trade enquiries, issue
                      quotations, fulfill export orders, coordinate shipping documentation, maintain
                      audit logs, and communicate operational status updates. We do not sell or rent
                      buyer contact lists to third parties.
                    </p>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-jd-deep">
                      3. Document Confidentiality &amp; Security
                    </h2>
                    <p className="mt-2 text-jd-muted">
                      Commercial quotations, invoices, packing lists, and shipping documents are
                      stored privately and exposed only to authorized staff and the specific
                      counterparty buyer account via authenticated sessions.
                    </p>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-jd-deep">
                      4. Data Requests &amp; Contact
                    </h2>
                    <p className="mt-2 text-jd-muted">
                      To request correction or deletion of business contact records, email{' '}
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

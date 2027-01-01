import type { Metadata } from 'next';
import { Clock, ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import { Badge, Card, CardContent, Container } from '@jd/ui';
import { EnquiryForm } from '@/components/EnquiryForm';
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
  return buildCmsPageMetadata('contact', {
    title: 'Contact Us',
    description:
      'Contact JD Enterprises in Bhopal, Madhya Pradesh, India for agricultural commodity export enquiries, specifications, and commercial partnerships.',
  });
}

export default async function ContactPage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('contact'),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  const cmsPage = pageRes.page;
  const contact = bootstrap.contactAndSocial;
  const enabledSocials = (contact.socialLinks ?? []).filter((s) => s.enabled);

  return (
    <div>
      <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-b from-jd-ice/80 to-white py-14">
        <div className="jd-surface-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <Container className="relative">
          <Badge tone="ice">Trade Desk</Badge>
          <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
            {cmsPage?.pageHeading || `Contact ${contact.companyName}`}
          </h1>
          <p className="mt-3 max-w-2xl text-base text-jd-muted sm:text-lg">
            {cmsPage?.subheading ||
              'Connect directly with our Bhopal export desk for commercial discussions, sample coordination, and trade documentation questions.'}
          </p>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-4">
              <Card surface="ice" className="lg:sticky lg:top-28">
                <CardContent className="space-y-5 p-6">
                  <h2 className="text-lg font-extrabold text-jd-deep">
                    Direct Contact Channels
                  </h2>

                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-jd-blue shadow-xs">
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="text-sm">
                      <span className="block font-bold text-jd-deep">Office Location</span>
                      <span className="text-jd-muted">{contact.location}</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-jd-blue shadow-xs">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="text-sm">
                      <span className="block font-bold text-jd-deep">Phone / WhatsApp</span>
                      <a
                        href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                        className="font-semibold text-jd-blue hover:underline"
                      >
                        {contact.phone}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-jd-blue shadow-xs">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="text-sm">
                      <span className="block font-bold text-jd-deep">Email</span>
                      <a
                        href={`mailto:${contact.email}`}
                        className="break-all font-semibold text-jd-blue hover:underline"
                      >
                        {contact.email}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 border-t border-jd-border pt-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-jd-blue shadow-xs">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="text-xs text-jd-muted">
                      <span className="block font-bold text-jd-deep">Operating Hours</span>
                      <span>{contact.businessHours}</span>
                    </div>
                  </div>

                  {enabledSocials.length > 0 ? (
                    <div className="flex flex-wrap gap-2 border-t border-jd-border pt-4">
                      {enabledSocials.map((s) => (
                        <a
                          key={s.platform}
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-jd-border bg-white px-3 py-1.5 text-xs font-semibold text-jd-deep hover:border-jd-sky"
                        >
                          <span>{s.platform}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-8">
              <EnquiryForm
                mode="contact"
                heading="Send a General Commercial Enquiry"
                subheading="Looking for specific grades, container volumes, or partnership discussions? Share your enquiry below."
              />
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

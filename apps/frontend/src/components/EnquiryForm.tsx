'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  Mail,
  Paperclip,
  Send,
  Trash2,
} from 'lucide-react';
import { INCOTERMS, type EnquirySource } from '@jd/shared';
import { publicEnquirySchema, type PublicEnquiryInput } from '@jd/validators';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { Button, Card, CardContent, FormField, Input, Select, Textarea } from '@jd/ui';
import { SITE_CONTACT } from '@/data/catalog';

export interface EnquiryFormProps {
  mode: 'contact' | 'rfq' | 'product';
  defaultProductInterest?: string;
  productId?: string;
  packagingOptions?: string[];
  heading?: string;
  subheading?: string;
}

interface UploadedAttachment {
  documentId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

interface PublicProductOption {
  id?: string;
  name: string;
}

const DEFAULT_PRODUCT_OPTIONS: PublicProductOption[] = [
  { name: '1121 Steam Basmati Rice' },
  { name: '1121 Golden Sella Basmati Rice' },
  { name: '1121 Creamy Sella Basmati Rice' },
  { name: 'Non-Basmati Rice (IR64 / PR11)' },
  { name: 'Non-GMO Yellow Soybean (Food Grade)' },
  { name: 'Non-GMO Yellow Soybean (Milling / FAQ)' },
  { name: 'Soybean Meal' },
  { name: 'Rice & Soybean Combined Enquiry' },
];

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

function resolveSource(mode: EnquiryFormProps['mode']): EnquirySource {
  if (mode === 'contact') return 'website_contact';
  if (mode === 'product') return 'website_product';
  return 'website_rfq';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type FieldErrors = Partial<Record<keyof PublicEnquiryInput, string>>;

export function EnquiryForm({
  mode,
  defaultProductInterest = '',
  productId,
  packagingOptions = [],
  heading,
  subheading,
}: EnquiryFormProps) {
  const validProductId = productId && OBJECT_ID_REGEX.test(productId) ? productId : undefined;
  const source = resolveSource(mode);

  const [liveProducts, setLiveProducts] = useState<PublicProductOption[]>([]);
  const [customProductMode, setCustomProductMode] = useState(false);
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const initialProductInterest =
    defaultProductInterest || (mode === 'rfq' ? '1121 Steam Basmati Rice' : '');

  const [form, setForm] = useState<PublicEnquiryInput>({
    type: mode === 'contact' ? 'general' : 'rfq',
    source,
    companyName: '',
    contactName: '',
    email: '',
    phone: '',
    country: '',
    productInterest: initialProductInterest,
    productId: validProductId ?? null,
    quantity: mode === 'contact' ? '' : '25 MT',
    packagingRequirement: '',
    preferredIncoterm: 'CIF',
    destinationPort: '',
    attachmentIds: [],
    message: '',
  });

  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState<
    | { status: 'idle' }
    | { status: 'saved'; referenceCode: string; type: string }
    | { status: 'api_unavailable'; reason: string }
    | { status: 'error'; message: string }
  >({ status: 'idle' });

  // Sync defaultProductInterest when parent changes selected variety tab
  useEffect(() => {
    if (!defaultProductInterest) return;
    setForm((prev) => ({
      ...prev,
      productInterest: defaultProductInterest,
      productId: validProductId ?? prev.productId ?? null,
    }));
    setCustomProductMode(false);
  }, [defaultProductInterest, validProductId]);

  // Fetch published products from MongoDB so newly published commodities appear automatically
  useEffect(() => {
    let active = true;
    const api = createApiClient();
    api
      .requestPaginated<Array<{ id: string; name: string }>>('/public/products?limit=50', {
        cache: 'no-store',
      })
      .then((res) => {
        if (!active || !Array.isArray(res.data)) return;
        setLiveProducts(res.data.map((p) => ({ id: p.id, name: p.name })));
      })
      .catch(() => {
        // Keep curated defaults silently when offline
      });
    return () => {
      active = false;
    };
  }, []);

  const productOptions = useMemo(() => {
    const merged: PublicProductOption[] = [];
    const seen = new Set<string>();

    const pushOption = (opt: PublicProductOption) => {
      const normalized = opt.name.trim();
      if (!normalized || seen.has(normalized.toLowerCase())) return;
      seen.add(normalized.toLowerCase());
      merged.push({ id: opt.id, name: normalized });
    };

    if (defaultProductInterest) {
      pushOption({ id: validProductId, name: defaultProductInterest });
    }
    for (const p of liveProducts) {
      pushOption(p);
    }
    for (const d of DEFAULT_PRODUCT_OPTIONS) {
      pushOption(d);
    }
    return merged;
  }, [defaultProductInterest, liveProducts, validProductId]);

  function updateField<K extends keyof PublicEnquiryInput>(key: K, value: PublicEnquiryInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  }

  function handleSelectProduct(value: string) {
    if (value === '__custom__') {
      setCustomProductMode(true);
      setForm((prev) => ({ ...prev, productInterest: '', productId: null }));
      return;
    }
    setCustomProductMode(false);
    const matched = productOptions.find((o) => o.name === value);
    const matchedId = matched?.id && OBJECT_ID_REGEX.test(matched.id) ? matched.id : null;
    setForm((prev) => ({
      ...prev,
      productInterest: value,
      productId: matchedId ?? validProductId ?? null,
    }));
    if (errors.productInterest) {
      setErrors((prev) => ({ ...prev, productInterest: undefined }));
    }
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setAttachmentError(null);
    if (attachments.length >= 5) {
      setAttachmentError('Maximum 5 supporting documents can be attached per enquiry.');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setAttachmentError('Attachment exceeds the 10 MB limit.');
      e.target.value = '';
      return;
    }

    setUploadingAttachment(true);
    try {
      const api = createApiClient();
      const body = new FormData();
      body.append('file', file);
      const uploaded = await api.request<UploadedAttachment>('/public/enquiries/attachments', {
        method: 'POST',
        body,
      });
      setAttachments((prev) => [...prev, uploaded]);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setAttachmentError(err.message);
      } else {
        setAttachmentError('Could not upload attachment right now. Please try again.');
      }
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  }

  function removeAttachment(docId: string) {
    setAttachments((prev) => prev.filter((a) => a.documentId !== docId));
  }

  function resetForNewEnquiry() {
    setAttachments([]);
    setAttachmentError(null);
    setCustomProductMode(false);
    setErrors({});
    setSubmitState({ status: 'idle' });
    setForm({
      type: mode === 'contact' ? 'general' : 'rfq',
      source,
      companyName: '',
      contactName: '',
      email: '',
      phone: '',
      country: '',
      productInterest: initialProductInterest,
      productId: validProductId ?? null,
      quantity: mode === 'contact' ? '' : '25 MT',
      packagingRequirement: '',
      preferredIncoterm: 'CIF',
      destinationPort: '',
      attachmentIds: [],
      message: '',
    });
  }

  function buildMailtoHref(): string {
    const subject = encodeURIComponent(
      `[${form.type.toUpperCase()}] ${form.productInterest || 'Export Enquiry'} — ${form.companyName}`,
    );
    const body = encodeURIComponent(
      [
        `Company: ${form.companyName}`,
        `Contact: ${form.contactName}`,
        `Email: ${form.email}`,
        `Phone: ${form.phone}`,
        `Destination Country: ${form.country}`,
        `Product Interest: ${form.productInterest}`,
        `Quantity: ${form.quantity || 'N/A'}`,
        `Packaging: ${form.packagingRequirement || 'N/A'}`,
        `Preferred Incoterm: ${form.preferredIncoterm || 'N/A'}`,
        `Destination Port: ${form.destinationPort || 'N/A'}`,
        '',
        'Requirement Details:',
        form.message,
      ].join('\n'),
    );
    return `mailto:${SITE_CONTACT.email}?subject=${subject}&body=${body}`;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitState({ status: 'idle' });

    const payloadCandidate = {
      ...form,
      source,
      productId:
        form.productId && OBJECT_ID_REGEX.test(form.productId) ? form.productId : undefined,
      quantity: form.quantity?.trim() || undefined,
      packagingRequirement: form.packagingRequirement?.trim() || undefined,
      destinationPort: form.destinationPort?.trim() || undefined,
      attachmentIds:
        attachments.length > 0 ? attachments.map((a) => a.documentId) : undefined,
    };

    const parsed = publicEnquirySchema.safeParse(payloadCandidate);

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof PublicEnquiryInput | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const api = createApiClient();
      const response = await api.request<{
        id: string;
        referenceCode: string;
        type: string;
      }>('/public/enquiries', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSubmitState({
        status: 'saved',
        referenceCode: response.referenceCode,
        type: response.type,
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 400 && err.details) {
          const apiErrors: FieldErrors = {};
          for (const d of err.details) {
            if (d.field) {
              apiErrors[d.field as keyof PublicEnquiryInput] = d.message;
            }
          }
          setErrors(apiErrors);
          setSubmitState({ status: 'error', message: err.message });
        } else {
          setSubmitState({ status: 'error', message: err.message });
        }
      } else {
        setSubmitState({
          status: 'api_unavailable',
          reason:
            'Trade API server is unreachable right now. Nothing was stored in the database—you can send your validated enquiry directly via email below.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const selectValue = customProductMode
    ? '__custom__'
    : productOptions.some((o) => o.name === form.productInterest)
      ? form.productInterest
      : form.productInterest
        ? '__custom__'
        : '';

  return (
    <Card surface="dimensional">
      <CardContent className="p-6 sm:p-8">
        {heading ? (
          <div className="mb-6 border-b border-jd-border pb-4">
            <h3 className="text-xl font-extrabold tracking-tight text-jd-deep">{heading}</h3>
            {subheading ? <p className="mt-1 text-sm text-jd-muted">{subheading}</p> : null}
          </div>
        ) : null}

        {submitState.status === 'saved' ? (
          <div
            role="status"
            data-testid="enquiry-submit-success"
            className="space-y-4 rounded-lg border border-emerald-200 bg-emerald-50 p-6 text-emerald-950"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
              <div className="space-y-1">
                <h4 className="text-base font-bold">
                  Trade Enquiry Recorded in JD Enterprises CRM
                </h4>
                <p className="text-sm text-emerald-900">
                  Reference Number:{' '}
                  <span className="rounded bg-white px-2 py-0.5 font-mono font-bold text-jd-navy">
                    {submitState.referenceCode}
                  </span>
                </p>
                <p className="text-xs leading-relaxed text-emerald-900/85">
                  Our Bhopal export desk has logged your requirement ({form.productInterest}) and
                  dispatched a confirmation email to <span className="font-semibold">{form.email}</span>.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={resetForNewEnquiry}>
                Submit Another Enquiry
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                id={`${mode}-company`}
                label="Company / Organization"
                required
                error={errors.companyName}
              >
                <Input
                  id={`${mode}-company`}
                  name="companyName"
                  value={form.companyName}
                  onChange={(e) => updateField('companyName', e.target.value)}
                  placeholder="e.g., Al Noor Commodities LLC"
                  hasError={Boolean(errors.companyName)}
                />
              </FormField>

              <FormField
                id={`${mode}-contact`}
                label="Contact Person"
                required
                error={errors.contactName}
              >
                <Input
                  id={`${mode}-contact`}
                  name="contactName"
                  value={form.contactName}
                  onChange={(e) => updateField('contactName', e.target.value)}
                  placeholder="Full name"
                  hasError={Boolean(errors.contactName)}
                />
              </FormField>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField id={`${mode}-email`} label="Business Email" required error={errors.email}>
                <Input
                  id={`${mode}-email`}
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="procurement@company.com"
                  hasError={Boolean(errors.email)}
                />
              </FormField>

              <FormField id={`${mode}-phone`} label="Phone / WhatsApp" required error={errors.phone}>
                <Input
                  id={`${mode}-phone`}
                  name="phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+971 50 000 0000"
                  hasError={Boolean(errors.phone)}
                />
              </FormField>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                id={`${mode}-country`}
                label="Destination Country"
                required
                error={errors.country}
              >
                <Input
                  id={`${mode}-country`}
                  name="country"
                  value={form.country}
                  onChange={(e) => updateField('country', e.target.value)}
                  placeholder="e.g., UAE, Saudi Arabia, India"
                  hasError={Boolean(errors.country)}
                />
              </FormField>

              <FormField
                id={`${mode}-product`}
                label="Commodity / Grade Interest"
                required
                error={errors.productInterest}
              >
                <Select
                  id={`${mode}-product`}
                  name="productInterestSelect"
                  value={selectValue}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  hasError={Boolean(errors.productInterest)}
                >
                  <option value="">Select commodity or variety</option>
                  {productOptions.map((option) => (
                    <option key={option.name} value={option.name}>
                      {option.name}
                    </option>
                  ))}
                  <option value="__custom__">Other / Custom Commodity Specification...</option>
                </Select>
              </FormField>
            </div>

            {selectValue === '__custom__' ? (
              <FormField
                id={`${mode}-custom-product`}
                label="Specify Commodity / Grade"
                required
                error={errors.productInterest}
              >
                <Input
                  id={`${mode}-custom-product`}
                  name="productInterest"
                  value={form.productInterest}
                  onChange={(e) => updateField('productInterest', e.target.value)}
                  placeholder="e.g., Sugandha Steam Basmati Rice (Custom Grade)"
                  hasError={Boolean(errors.productInterest)}
                />
              </FormField>
            ) : null}

            {mode !== 'contact' ? (
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField id={`${mode}-qty`} label="Estimated Quantity" error={errors.quantity}>
                  <Input
                    id={`${mode}-qty`}
                    name="quantity"
                    value={form.quantity ?? ''}
                    onChange={(e) => updateField('quantity', e.target.value)}
                    placeholder="e.g., 25 MT / 2 x 20' FCL"
                    hasError={Boolean(errors.quantity)}
                  />
                </FormField>

                <FormField
                  id={`${mode}-packaging`}
                  label="Packaging Requirement"
                  error={errors.packagingRequirement}
                >
                  <Input
                    id={`${mode}-packaging`}
                    name="packagingRequirement"
                    list={`${mode}-packaging-suggestions`}
                    value={form.packagingRequirement ?? ''}
                    onChange={(e) => updateField('packagingRequirement', e.target.value)}
                    placeholder="e.g., 25 kg PP Woven / 50 kg Jute / Private Label"
                    hasError={Boolean(errors.packagingRequirement)}
                  />
                  <datalist id={`${mode}-packaging-suggestions`}>
                    {packagingOptions.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                    <option value="25 kg PP Woven Bags" />
                    <option value="50 kg PP Woven Bags" />
                    <option value="20 kg BOPP / Non-Woven Bags (Private Label)" />
                    <option value="50 kg Jute Bags" />
                    <option value="1 MT Jumbo Bags (FIBC)" />
                  </datalist>
                </FormField>

                <FormField
                  id={`${mode}-incoterm`}
                  label="Preferred Incoterm"
                  error={errors.preferredIncoterm}
                >
                  <Select
                    id={`${mode}-incoterm`}
                    name="preferredIncoterm"
                    value={form.preferredIncoterm ?? 'CIF'}
                    onChange={(e) =>
                      updateField(
                        'preferredIncoterm',
                        e.target.value as PublicEnquiryInput['preferredIncoterm'],
                      )
                    }
                  >
                    {INCOTERMS.map((term) => (
                      <option key={term} value={term}>
                        {term}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField id={`${mode}-port`} label="Destination Port" error={errors.destinationPort}>
                  <Input
                    id={`${mode}-port`}
                    name="destinationPort"
                    value={form.destinationPort ?? ''}
                    onChange={(e) => updateField('destinationPort', e.target.value)}
                    placeholder="e.g., Jebel Ali, Dammam, Hamad Port"
                    hasError={Boolean(errors.destinationPort)}
                  />
                </FormField>
              </div>
            ) : null}

            <FormField
              id={`${mode}-message`}
              label="Specifications, Inspection & Timeline Details"
              required
              error={errors.message}
            >
              <Textarea
                id={`${mode}-message`}
                name="message"
                value={form.message}
                onChange={(e) => updateField('message', e.target.value)}
                placeholder="Include moisture/broken tolerances, inspection expectations (e.g., SGS/Intertek), labeling language, and target shipment window."
                hasError={Boolean(errors.message)}
              />
            </FormField>

            {/* Optional Supporting Spec / RFQ Document Attachment */}
            <div className="rounded-2xl border border-jd-border bg-jd-ice/55 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold tracking-wider text-jd-deep uppercase">
                    Supporting Specification / Packing Sheet (Optional)
                  </p>
                  <p className="text-xs text-jd-muted">
                    Attach RFQ sheet, bag artwork brief, or spec sheet (PDF, Office, CSV, or image up
                    to 10 MB, max 5 files). Stored privately for our export team.
                  </p>
                </div>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
                    className="sr-only"
                    onChange={handleFileUpload}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingAttachment || attachments.length >= 5}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingAttachment ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Paperclip className="h-3.5 w-3.5" />
                        <span>Attach Document</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {attachmentError ? (
                <p role="alert" className="mt-2 text-xs font-medium text-red-700">
                  {attachmentError}
                </p>
              ) : null}

              {attachments.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {attachments.map((att) => (
                    <li
                      key={att.documentId}
                      className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-jd-navy">
                        <FileText className="h-4 w-4 shrink-0 text-jd-blue" />
                        <span className="truncate font-medium">{att.filename}</span>
                        <span className="shrink-0 text-jd-ink/60">({formatBytes(att.sizeBytes)})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAttachment(att.documentId)}
                        className="rounded p-1 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                        aria-label={`Remove ${att.filename}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {submitState.status === 'api_unavailable' ? (
              <div
                role="status"
                className="space-y-3 rounded-md border border-jd-blue/30 bg-jd-bg p-4 text-sm text-jd-navy"
              >
                <div className="flex items-start gap-2.5">
                  <Info className="mt-0.5 h-5 w-5 shrink-0 text-jd-blue" />
                  <div>
                    <p className="font-semibold">Trade API Unreachable</p>
                    <p className="mt-1 text-xs leading-relaxed text-jd-ink/80">
                      {submitState.reason}
                    </p>
                  </div>
                </div>
                <a
                  href={buildMailtoHref()}
                  className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-jd-deep"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Send Validated Enquiry via Email ({SITE_CONTACT.email})</span>
                </a>
              </div>
            ) : null}

            {submitState.status === 'error' ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-900"
              >
                {submitState.message}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <p className="text-xs text-jd-ink/65">
                Direct trade desk: <span className="font-semibold">{SITE_CONTACT.phone}</span>
              </p>
              <Button type="submit" size="lg" disabled={submitting || uploadingAttachment}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>{mode === 'contact' ? 'Send Trade Enquiry' : 'Submit Quote Request'}</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FileText, Paperclip, Plus, Send, Trash2 } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { INCOTERMS, type IncotermCode, type RfqDto } from '@jd/shared';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  FormField,
  Input,
  Select,
  Textarea,
  useToast,
} from '@jd/ui';
import { PortalShell } from '@/components/PortalShell';

interface PortalProductOption {
  id: string;
  name: string;
  grades: string[];
  varieties: Array<{
    name: string;
    grade: string;
    moistureMax: string;
    brokenMax?: string;
    proteinMin?: string;
  }>;
  packagingOptions: string[];
  moq: { quantity: number; unit: string };
}

interface PortalRfqLine {
  productId: string | null;
  productName: string;
  grade: string;
  specifications: string;
  quantity: string;
  unit: string;
  packagingRequirement: string;
}

interface UploadedDoc {
  documentId: string;
  filename: string;
}

function NewBuyerRfqForm() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [products, setProducts] = useState<PortalProductOption[]>([]);
  const [destinationCountry, setDestinationCountry] = useState('');
  const [destinationPort, setDestinationPort] = useState('');
  const [preferredDeliveryDate, setPreferredDeliveryDate] = useState('');
  const [incoterm, setIncoterm] = useState<IncotermCode>('CIF');
  const [paymentPreferences, setPaymentPreferences] = useState('');
  const [buyerNotes, setBuyerNotes] = useState('');
  const [attachments, setAttachments] = useState<UploadedDoc[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<PortalRfqLine[]>([
    {
      productId: null,
      productName: '1121 Steam Basmati Rice',
      grade: 'Export Grade A',
      specifications: 'Moisture max 12.5%, broken max 1%',
      quantity: '25',
      unit: 'MT',
      packagingRequirement: '25 kg PP Woven Bags',
    },
  ]);

  useEffect(() => {
    const api = createApiClient();
    Promise.all([
      api.request<{ country: string; destinationPorts: string[]; preferredIncoterms?: IncotermCode }>(
        '/portal/profile',
      ),
      api.request<PortalProductOption[]>('/portal/products'),
    ])
      .then(([prof, prods]) => {
        setDestinationCountry((c) => c || prof.country);
        setDestinationPort((p) => p || prof.destinationPorts?.[0] || '');
        if (prof.preferredIncoterms) setIncoterm(prof.preferredIncoterms);
        setProducts(prods);
      })
      .catch(() => {
        // non-blocking
      });
  }, []);

  function handleSelectProduct(idx: number, prodId: string) {
    const p = products.find((x) => x.id === prodId);
    if (!p) {
      setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, productId: null } : r)));
      return;
    }
    const v = p.varieties?.[0];
    setItems((prev) =>
      prev.map((r, i) =>
        i === idx
          ? {
              ...r,
              productId: p.id,
              productName: p.name,
              grade: v?.grade || p.grades?.[0] || 'Standard Export Grade',
              specifications: v
                ? `Moisture max ${v.moistureMax}${v.brokenMax ? `, Broken max ${v.brokenMax}` : ''}`
                : r.specifications,
              packagingRequirement: p.packagingOptions?.[0] || r.packagingRequirement,
              unit: p.moq?.unit || 'MT',
            }
          : r,
      ),
    );
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const api = createApiClient();
      const body = new FormData();
      body.append('file', file);
      const uploaded = await api.request<UploadedDoc>('/portal/rfqs/attachments', {
        method: 'POST',
        body,
      });
      setAttachments((prev) => [...prev, uploaded]);
      pushToast({ title: 'Specification Attached', message: file.name, tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Upload Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to attach document',
        tone: 'error',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSubmit(e: FormEvent, submitImmediately: boolean) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const api = createApiClient();
      const created = await api.request<RfqDto>('/portal/rfqs', {
        method: 'POST',
        body: JSON.stringify({
          submitImmediately,
          destinationCountry: destinationCountry.trim(),
          destinationPort: destinationPort.trim(),
          preferredDeliveryDate: preferredDeliveryDate
            ? new Date(`${preferredDeliveryDate}T00:00:00.000Z`).toISOString()
            : null,
          incoterm,
          paymentPreferences: paymentPreferences.trim() || undefined,
          buyerNotes: buyerNotes.trim() || undefined,
          attachmentIds: attachments.map((a) => a.documentId),
          items: items.map((it) => ({
            productId: it.productId || null,
            productName: it.productName.trim(),
            grade: it.grade.trim(),
            specifications: it.specifications.trim() || undefined,
            quantity: Number(it.quantity),
            unit: it.unit.trim() || 'MT',
            packagingRequirement: it.packagingRequirement.trim() || undefined,
          })),
        }),
      });
      pushToast({
        title: submitImmediately ? 'RFQ Submitted' : 'RFQ Saved as Draft',
        message: `${created.rfqNumber} created.`,
        tone: 'success',
      });
      router.push(`/rfqs/${created.id}`);
    } catch (err) {
      pushToast({
        title: 'Submission Failed',
        message: err instanceof ApiClientError ? err.message : 'Check required RFQ fields',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => handleSubmit(e, true)} className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <Link
          href="/rfqs"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to My RFQs</span>
        </Link>
        <div className="flex items-center gap-2">
          <FileText className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-bold text-jd-navy">Submit Request for Quotation (RFQ)</h1>
        </div>
        <p className="mt-1 text-sm text-jd-ink/75">
          Select one or more Rice or Soybean commodities, specify grades, quantities, packaging,
          and destination logistics.
        </p>
      </div>

      <Card>
        <CardHeader>
          <span className="font-bold text-jd-navy">Destination &amp; Delivery Terms</span>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField id="prfq-country" label="Destination Country" required>
            <Input
              id="prfq-country"
              required
              value={destinationCountry}
              onChange={(e) => setDestinationCountry(e.target.value)}
              placeholder="e.g., UAE"
            />
          </FormField>
          <FormField id="prfq-port" label="Destination Port" required>
            <Input
              id="prfq-port"
              required
              value={destinationPort}
              onChange={(e) => setDestinationPort(e.target.value)}
              placeholder="e.g., Jebel Ali"
            />
          </FormField>
          <FormField id="prfq-inco" label="Preferred Incoterms" required>
            <Select
              id="prfq-inco"
              value={incoterm}
              onChange={(e) => setIncoterm(e.target.value as IncotermCode)}
            >
              {INCOTERMS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="prfq-date" label="Preferred Delivery Date">
            <Input
              id="prfq-date"
              type="date"
              value={preferredDeliveryDate}
              onChange={(e) => setPreferredDeliveryDate(e.target.value)}
            />
          </FormField>
          <FormField id="prfq-pay" label="Payment Preference" className="sm:col-span-2">
            <Input
              id="prfq-pay"
              value={paymentPreferences}
              onChange={(e) => setPaymentPreferences(e.target.value)}
              placeholder="e.g., 30% Advance TT, 70% Against BL / L/C at sight"
            />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <span className="font-bold text-jd-navy">Commodities Requested ({items.length})</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              setItems((prev) => [
                ...prev,
                {
                  productId: null,
                  productName: 'Non-GMO Yellow Soybean',
                  grade: 'Food Grade',
                  specifications: 'Protein min 38%, Moisture max 12%',
                  quantity: '25',
                  unit: 'MT',
                  packagingRequirement: '50 kg PP Woven Bags',
                },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Another Product</span>
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {items.map((it, idx) => (
            <div key={idx} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-jd-navy uppercase">Item #{idx + 1}</span>
                {items.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id={`pp-cat-${idx}`} label="Select Catalogue Commodity">
                  <Select
                    id={`pp-cat-${idx}`}
                    value={it.productId ?? ''}
                    onChange={(e) => handleSelectProduct(idx, e.target.value)}
                  >
                    <option value="">Custom Specification</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField id={`pp-name-${idx}`} label="Commodity Name" required>
                  <Input
                    id={`pp-name-${idx}`}
                    required
                    value={it.productName}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, productName: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>
                <FormField id={`pp-grade-${idx}`} label="Grade / Variety" required>
                  <Input
                    id={`pp-grade-${idx}`}
                    required
                    value={it.grade}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, grade: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <FormField id={`pp-qty-${idx}`} label="Quantity" required>
                  <Input
                    id={`pp-qty-${idx}`}
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={it.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>
                <FormField id={`pp-unit-${idx}`} label="Unit" required>
                  <Input
                    id={`pp-unit-${idx}`}
                    required
                    value={it.unit}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>
                <FormField id={`pp-pack-${idx}`} label="Packaging" className="sm:col-span-2">
                  <Input
                    id={`pp-pack-${idx}`}
                    value={it.packagingRequirement}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, packagingRequirement: e.target.value } : r,
                        ),
                      )
                    }
                  />
                </FormField>
              </div>

              <FormField id={`pp-specs-${idx}`} label="Quality Specifications & Tolerances">
                <Input
                  id={`pp-specs-${idx}`}
                  value={it.specifications}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, specifications: e.target.value } : r)),
                    )
                  }
                />
              </FormField>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <FormField id="prfq-notes" label="Additional Buyer Notes">
            <Textarea
              id="prfq-notes"
              rows={3}
              value={buyerNotes}
              onChange={(e) => setBuyerNotes(e.target.value)}
              placeholder="Private label instructions, port inspection agency, shipment schedule..."
            />
          </FormField>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 bg-slate-50/70 p-3 text-xs">
            <span>Attach spec sheet or bag artwork brief (optional PDF / image / Excel)</span>
            <div>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
                className="sr-only"
                onChange={handleFileUpload}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span>{uploading ? 'Uploading...' : 'Attach File'}</span>
              </Button>
            </div>
          </div>

          {attachments.length > 0 ? (
            <ul className="space-y-1.5 text-xs">
              {attachments.map((a) => (
                <li key={a.documentId} className="rounded border border-slate-200 px-3 py-1.5">
                  {a.filename}
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={(e) => handleSubmit(e, false)}
        >
          Save as Draft
        </Button>
        <Button type="submit" disabled={submitting}>
          <Send className="h-4 w-4" />
          <span>{submitting ? 'Submitting...' : 'Submit RFQ to JD Enterprises'}</span>
        </Button>
      </div>
    </form>
  );
}

export default function PortalNewRfqPage() {
  return (
    <PortalShell>
      <NewBuyerRfqForm />
    </PortalShell>
  );
}

'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, FileText, Plus, Save, Trash2 } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import { INCOTERMS, type IncotermCode, type RfqDto } from '@jd/shared';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  FormField,
  Input,
  LoadingState,
  Select,
  Textarea,
  useToast,
} from '@jd/ui';
import type { AdminProductDto } from '@/lib/cms-types';
import type { AdminBuyerDto, CrmStaffMemberDto } from '@/lib/crm-types';

interface RfqLineForm {
  productId: string | null;
  productName: string;
  grade: string;
  specifications: string;
  quantity: string;
  unit: string;
  packagingRequirement: string;
}

function AdminNewRfqInner() {
  const router = useRouter();
  const params = useSearchParams();
  const preselectedBuyerId = params.get('buyerId') ?? '';
  const { pushToast } = useToast();

  const [buyers, setBuyers] = useState<AdminBuyerDto[]>([]);
  const [products, setProducts] = useState<AdminProductDto[]>([]);
  const [staff, setStaff] = useState<CrmStaffMemberDto[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [buyerId, setBuyerId] = useState(preselectedBuyerId);
  const [destinationCountry, setDestinationCountry] = useState('');
  const [destinationPort, setDestinationPort] = useState('');
  const [preferredDeliveryDate, setPreferredDeliveryDate] = useState('');
  const [incoterm, setIncoterm] = useState<IncotermCode>('CIF');
  const [paymentPreferences, setPaymentPreferences] = useState('30% Advance TT, 70% Against BL');
  const [buyerNotes, setBuyerNotes] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [items, setItems] = useState<RfqLineForm[]>([
    {
      productId: null,
      productName: '1121 Steam Basmati Rice',
      grade: 'Export Grade A',
      specifications: 'Moisture max 12.5%, broken max 1%',
      quantity: '50',
      unit: 'MT',
      packagingRequirement: '25 kg PP Woven Bags',
    },
  ]);

  useEffect(() => {
    const api = createApiClient();
    Promise.all([
      api.requestPaginated<AdminBuyerDto[]>('/admin/crm/buyers?limit=100'),
      api.request<AdminProductDto[]>('/admin/products?limit=50&status=published'),
      api.request<CrmStaffMemberDto[]>('/admin/crm/staff'),
    ])
      .then(([bRes, pList, stList]) => {
        setBuyers(bRes.data);
        setProducts(pList);
        setStaff(stList);
        const match = bRes.data.find((b) => b.id === preselectedBuyerId) ?? bRes.data[0];
        if (match) {
          if (!preselectedBuyerId) setBuyerId(match.id);
          setDestinationCountry((prev) => prev || match.country);
          setDestinationPort((prev) => prev || match.destinationPorts[0] || '');
          if (match.preferredIncoterms) setIncoterm(match.preferredIncoterms);
        }
      })
      .catch(() => {
        // non-blocking
      });
  }, [preselectedBuyerId]);

  function handleBuyerChange(id: string) {
    setBuyerId(id);
    const b = buyers.find((x) => x.id === id);
    if (b) {
      setDestinationCountry(b.country);
      if (b.destinationPorts[0]) setDestinationPort(b.destinationPorts[0]);
      if (b.preferredIncoterms) setIncoterm(b.preferredIncoterms);
    }
  }

  function handleProductSelect(idx: number, prodId: string) {
    const prod = products.find((p) => p.id === prodId);
    if (!prod) {
      setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, productId: null } : r)));
      return;
    }
    const v = prod.varieties?.[0];
    setItems((prev) =>
      prev.map((r, i) =>
        i === idx
          ? {
              ...r,
              productId: prod.id,
              productName: prod.name,
              grade: v?.grade || prod.grades?.[0] || 'Standard Export Grade',
              specifications: v
                ? `Moisture max ${v.moistureMax}${v.brokenMax ? `, Broken max ${v.brokenMax}` : ''}`
                : prod.shortDescription.slice(0, 180),
              packagingRequirement: prod.packagingOptions?.[0] || r.packagingRequirement,
              unit: prod.moq?.unit || r.unit,
            }
          : r,
      ),
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!buyerId) {
      pushToast({ title: 'Select a Buyer', tone: 'warning' });
      return;
    }
    setSubmitting(true);
    try {
      const api = createApiClient();
      const created = await api.request<RfqDto>('/admin/rfqs', {
        method: 'POST',
        body: JSON.stringify({
          buyerId,
          submitImmediately: true,
          destinationCountry: destinationCountry.trim(),
          destinationPort: destinationPort.trim(),
          preferredDeliveryDate: preferredDeliveryDate
            ? new Date(`${preferredDeliveryDate}T00:00:00.000Z`).toISOString()
            : null,
          incoterm,
          paymentPreferences: paymentPreferences.trim() || undefined,
          buyerNotes: buyerNotes.trim() || undefined,
          assignedTo: assignedTo || null,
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
        title: 'RFQ Created',
        message: `${created.rfqNumber} created for ${created.buyer.companyName}`,
        tone: 'success',
      });
      router.push(`/rfqs/${created.id}`);
    } catch (err) {
      pushToast({
        title: 'Failed to create RFQ',
        message: err instanceof ApiClientError ? err.message : 'Check required RFQ fields',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <Link
          href="/rfqs"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to RFQs</span>
        </Link>
        <div className="flex items-center gap-2">
          <FileText className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-bold text-jd-navy">Create Export RFQ</h1>
        </div>
      </div>

      <Card>
        <CardHeader>
          <span className="font-bold text-jd-navy">Buyer &amp; Delivery Requirements</span>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField id="rfq-buyer" label="Buyer Profile" required>
            <Select
              id="rfq-buyer"
              required
              value={buyerId}
              onChange={(e) => handleBuyerChange(e.target.value)}
            >
              <option value="">Select Buyer...</option>
              {buyers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.companyName} ({b.country})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField id="rfq-country" label="Destination Country" required>
            <Input
              id="rfq-country"
              required
              value={destinationCountry}
              onChange={(e) => setDestinationCountry(e.target.value)}
            />
          </FormField>

          <FormField id="rfq-port" label="Destination Port" required>
            <Input
              id="rfq-port"
              required
              value={destinationPort}
              onChange={(e) => setDestinationPort(e.target.value)}
              placeholder="e.g., Jebel Ali"
            />
          </FormField>

          <FormField id="rfq-incoterm" label="Preferred Incoterms">
            <Select
              id="rfq-incoterm"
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

          <FormField id="rfq-delivery" label="Preferred Delivery Date">
            <Input
              id="rfq-delivery"
              type="date"
              value={preferredDeliveryDate}
              onChange={(e) => setPreferredDeliveryDate(e.target.value)}
            />
          </FormField>

          <FormField id="rfq-assign" label="Assign Sales Specialist">
            <Select
              id="rfq-assign"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
            >
              <option value="">Unassigned</option>
              {staff.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </Select>
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <span className="font-bold text-jd-navy">Requested Commodities ({items.length})</span>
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
                  specifications: '',
                  quantity: '25',
                  unit: 'MT',
                  packagingRequirement: '50 kg PP Woven Bags',
                },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Product</span>
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {items.map((it, idx) => (
            <div key={idx} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-jd-navy uppercase">Product #{idx + 1}</span>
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
                <FormField id={`p-cat-${idx}`} label="Catalogue Product">
                  <Select
                    id={`p-cat-${idx}`}
                    value={it.productId ?? ''}
                    onChange={(e) => handleProductSelect(idx, e.target.value)}
                  >
                    <option value="">Custom Commodity</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField id={`p-name-${idx}`} label="Commodity Name" required>
                  <Input
                    id={`p-name-${idx}`}
                    required
                    value={it.productName}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, productName: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>
                <FormField id={`p-grade-${idx}`} label="Grade" required>
                  <Input
                    id={`p-grade-${idx}`}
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
                <FormField id={`p-qty-${idx}`} label="Quantity" required>
                  <Input
                    id={`p-qty-${idx}`}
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
                <FormField id={`p-unit-${idx}`} label="Unit" required>
                  <Input
                    id={`p-unit-${idx}`}
                    required
                    value={it.unit}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>
                <FormField id={`p-pack-${idx}`} label="Packaging" className="sm:col-span-2">
                  <Input
                    id={`p-pack-${idx}`}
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

              <FormField id={`p-spec-${idx}`} label="Specifications">
                <Input
                  id={`p-spec-${idx}`}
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
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
          <FormField id="rfq-pay" label="Payment Preferences">
            <Input
              id="rfq-pay"
              value={paymentPreferences}
              onChange={(e) => setPaymentPreferences(e.target.value)}
            />
          </FormField>
          <FormField id="rfq-notes" label="Buyer / Requirement Notes">
            <Textarea
              id="rfq-notes"
              rows={2}
              value={buyerNotes}
              onChange={(e) => setBuyerNotes(e.target.value)}
            />
          </FormField>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Link href="/rfqs">
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </Link>
        <Button type="submit" disabled={submitting}>
          <Save className="h-4 w-4" />
          <span>{submitting ? 'Submitting RFQ...' : 'Submit RFQ'}</span>
        </Button>
      </div>
    </form>
  );
}

export default function AdminNewRfqPage() {
  return (
    <Suspense fallback={<LoadingState label="Preparing RFQ builder..." />}>
      <AdminNewRfqInner />
    </Suspense>
  );
}

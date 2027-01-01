'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ClipboardList, Lock, Plus, Trash2 } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  CURRENCIES,
  INCOTERMS,
  type CurrencyCode,
  type IncotermCode,
  type OrderDto,
  type QuotationDto,
} from '@jd/shared';
import {
  Badge,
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
import type { AdminBuyerDto, CrmStaffMemberDto } from '@/lib/crm-types';
import { formatMoney, round2 } from '@/lib/rfq-quotation-types';

interface DraftLineItem {
  productId: string;
  productName: string;
  grade: string;
  specifications: string;
  packaging: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

interface CatalogProduct {
  id: string;
  name: string;
  origin: string;
  grades: string[];
  packagingOptions: string[];
}

function CreateOrderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const quotationIdParam = searchParams.get('quotationId') ?? '';
  const buyerIdParam = searchParams.get('buyerId') ?? '';
  const { pushToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [acceptedQuote, setAcceptedQuote] = useState<QuotationDto | null>(null);
  const [buyers, setBuyers] = useState<AdminBuyerDto[]>([]);
  const [staff, setStaff] = useState<CrmStaffMemberDto[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);

  // Shared metadata / conversion inputs
  const [poReference, setPoReference] = useState('');
  const [proformaInvoiceRef, setProformaInvoiceRef] = useState('');
  const [invoiceReference, setInvoiceReference] = useState('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [deliveryTerms, setDeliveryTerms] = useState('');
  const [initialStatus, setInitialStatus] = useState<
    'draft' | 'pending_confirmation' | 'confirmed' | 'advance_payment_pending'
  >('confirmed');
  const [assignedTo, setAssignedTo] = useState('');
  const [internalNote, setInternalNote] = useState('');

  // Manual order fields
  const [buyerId, setBuyerId] = useState(buyerIdParam);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [incoterm, setIncoterm] = useState<IncotermCode>('CIF');
  const [portOfLoading, setPortOfLoading] = useState('Mundra Port, India');
  const [destinationPort, setDestinationPort] = useState('Jebel Ali');
  const [destinationCountry, setDestinationCountry] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('30% Advance TT, 70% Against Copy of BL');
  const [packagingCharges, setPackagingCharges] = useState(0);
  const [freightCharges, setFreightCharges] = useState(0);
  const [insuranceCharges, setInsuranceCharges] = useState(0);
  const [items, setItems] = useState<DraftLineItem[]>([
    {
      productId: '',
      productName: '1121 Basmati Rice',
      grade: 'Grade A Export',
      specifications: 'Max 12% moisture, <1% broken',
      packaging: '25kg PP Woven Bags',
      quantity: 25,
      unit: 'MT',
      unitPrice: 1150,
    },
  ]);

  useEffect(() => {
    const api = createApiClient();
    Promise.all([
      api.requestPaginated<AdminBuyerDto[]>('/admin/crm/buyers?limit=100'),
      api.request<CrmStaffMemberDto[]>('/admin/crm/staff'),
      api.requestPaginated<CatalogProduct[]>('/admin/products?limit=100'),
      quotationIdParam
        ? api.request<QuotationDto>(`/admin/quotations/${quotationIdParam}`)
        : Promise.resolve(null),
    ])
      .then(([bRes, staffList, pRes, qt]) => {
        setBuyers(bRes.data);
        setStaff(staffList);
        setProducts(pRes.data);
        if (qt) {
          setAcceptedQuote(qt);
        } else if (buyerIdParam) {
          const matched = bRes.data.find((b) => b.id === buyerIdParam);
          if (matched) {
            setDestinationCountry(matched.country);
            setDestinationPort(matched.destinationPorts[0] ?? 'Jebel Ali');
            setCurrency(matched.preferredCurrency);
          }
        }
      })
      .catch((err) =>
        pushToast({
          title: 'Setup load failed',
          message: err instanceof ApiClientError ? err.message : 'Failed loading builder references',
          tone: 'error',
        }),
      )
      .finally(() => setLoading(false));
  }, [buyerIdParam, pushToast, quotationIdParam]);

  const manualSubtotal = useMemo(
    () =>
      round2(
        items.reduce(
          (acc, it) => acc + round2((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0)),
          0,
        ),
      ),
    [items],
  );
  const manualTotal = useMemo(
    () =>
      round2(
        manualSubtotal +
          (Number(packagingCharges) || 0) +
          (Number(freightCharges) || 0) +
          (Number(insuranceCharges) || 0),
      ),
    [freightCharges, insuranceCharges, manualSubtotal, packagingCharges],
  );

  function updateItem(idx: number, patch: Partial<DraftLineItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function selectCatalogProduct(idx: number, productId: string) {
    const prod = products.find((p) => p.id === productId);
    if (!prod) {
      updateItem(idx, { productId: '' });
      return;
    }
    updateItem(idx, {
      productId: prod.id,
      productName: prod.name,
      grade: prod.grades[0] ?? 'Export Standard',
      packaging: prod.packagingOptions[0] ?? '25kg PP Bags',
    });
  }

  async function handleConvertSubmit(e: FormEvent) {
    e.preventDefault();
    if (!acceptedQuote) return;
    setSubmitting(true);
    try {
      const api = createApiClient();
      const created = await api.request<OrderDto>(
        `/admin/orders/from-quotation/${acceptedQuote.id}`,
        {
          method: 'POST',
          body: JSON.stringify({
            poReference: poReference.trim() || undefined,
            proformaInvoiceRef: proformaInvoiceRef.trim() || undefined,
            invoiceReference: invoiceReference.trim() || undefined,
            expectedDeliveryDate: expectedDeliveryDate
              ? new Date(`${expectedDeliveryDate}T00:00:00.000Z`).toISOString()
              : null,
            deliveryTerms: deliveryTerms.trim() || undefined,
            initialStatus: initialStatus === 'draft' ? 'confirmed' : initialStatus,
            assignedTo: assignedTo || null,
            internalNote: internalNote.trim() || undefined,
          }),
        },
      );
      pushToast({
        title: `Order ${created.orderNumber} Created`,
        message: 'Accepted quotation converted with locked commercial snapshot.',
        tone: 'success',
      });
      router.push(`/orders/${created.id}`);
    } catch (err) {
      pushToast({
        title: 'Conversion Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to convert quotation',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    if (!buyerId) {
      pushToast({ title: 'Buyer Required', message: 'Please select a buyer company', tone: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const api = createApiClient();
      const created = await api.request<OrderDto>('/admin/orders', {
        method: 'POST',
        body: JSON.stringify({
          buyerId,
          expectedDeliveryDate: expectedDeliveryDate
            ? new Date(`${expectedDeliveryDate}T00:00:00.000Z`).toISOString()
            : null,
          items: items.map((it) => ({
            productId: it.productId || null,
            productName: it.productName.trim(),
            grade: it.grade.trim(),
            specifications: it.specifications.trim() || undefined,
            packaging: it.packaging.trim(),
            quantity: Number(it.quantity),
            unit: it.unit.trim(),
            unitPrice: Number(it.unitPrice),
          })),
          currency,
          packagingCharges: Number(packagingCharges) || 0,
          freightCharges: Number(freightCharges) || 0,
          insuranceCharges: Number(insuranceCharges) || 0,
          otherCharges: [],
          incoterm,
          portOfLoading: portOfLoading.trim(),
          destinationPort: destinationPort.trim(),
          destinationCountry: destinationCountry.trim() || 'UAE',
          paymentTerms: paymentTerms.trim(),
          deliveryTerms: deliveryTerms.trim() || undefined,
          poReference: poReference.trim() || undefined,
          proformaInvoiceRef: proformaInvoiceRef.trim() || undefined,
          invoiceReference: invoiceReference.trim() || undefined,
          initialStatus,
          assignedTo: assignedTo || null,
          internalNote: internalNote.trim() || undefined,
        }),
      });
      pushToast({
        title: `Order ${created.orderNumber} Created`,
        message: 'Manual export order saved cleanly.',
        tone: 'success',
      });
      router.push(`/orders/${created.id}`);
    } catch (err) {
      pushToast({
        title: 'Create Order Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to create order',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <LoadingState label="Preparing order workbench..." />;
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <Link
          href={acceptedQuote ? `/quotations/${acceptedQuote.id}` : '/orders'}
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{acceptedQuote ? `Back to ${acceptedQuote.quoteNumber}` : 'Back to Orders'}</span>
        </Link>
        <div className="flex items-center gap-2">
          <ClipboardList className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-bold text-jd-navy">
            {acceptedQuote
              ? `Convert ${acceptedQuote.quoteNumber} to Export Order`
              : 'Create Manual Export Order'}
          </h1>
        </div>
      </div>

      {acceptedQuote ? (
        <form onSubmit={handleConvertSubmit} className="space-y-6">
          <Card className="border-emerald-200 bg-emerald-50/40">
            <CardHeader className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold text-emerald-950">
                <Lock className="h-4 w-4 text-emerald-700" />
                <span>
                  Locked Quotation Snapshot — {acceptedQuote.quoteNumber} (Rev #
                  {acceptedQuote.revisionNumber})
                </span>
              </span>
              <Badge tone="success">
                {formatMoney(acceptedQuote.totalAmount, acceptedQuote.currency)}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-jd-ink/85">
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div>
                  <span className="text-jd-ink/60">Buyer:</span>{' '}
                  <strong>{acceptedQuote.buyer.companyName}</strong> ({acceptedQuote.buyer.country})
                </div>
                <div>
                  <span className="text-jd-ink/60">Route &amp; Term:</span>{' '}
                  <strong>
                    {acceptedQuote.incoterm} &bull; {acceptedQuote.portOfLoading} &rarr;{' '}
                    {acceptedQuote.destinationPort}
                  </strong>
                </div>
                <div>
                  <span className="text-jd-ink/60">Payment Terms:</span>{' '}
                  <strong>{acceptedQuote.paymentTerms}</strong>
                </div>
              </div>

              <div className="overflow-x-auto rounded border border-emerald-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-jd-bg font-bold text-jd-navy uppercase">
                    <tr>
                      <th className="px-3 py-2">Commodity &amp; Grade</th>
                      <th className="px-3 py-2">Packaging</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Unit Price</th>
                      <th className="px-3 py-2 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {acceptedQuote.items.map((it, i) => (
                      <tr key={`${it.productName}-${i}`}>
                        <td className="px-3 py-2">
                          <strong>{it.productName}</strong> — {it.grade}
                        </td>
                        <td className="px-3 py-2">{it.packaging}</td>
                        <td className="px-3 py-2 text-right">
                          {it.quantity} {it.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {formatMoney(it.unitPrice, acceptedQuote.currency)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-jd-navy">
                          {formatMoney(it.lineTotal, acceptedQuote.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">Commercial References &amp; Initialization</span>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField id="ord-po" label="Buyer PO Reference">
                <Input
                  id="ord-po"
                  value={poReference}
                  onChange={(e) => setPoReference(e.target.value)}
                  placeholder="PO-2026-881"
                />
              </FormField>
              <FormField id="ord-pi" label="Proforma Invoice Reference">
                <Input
                  id="ord-pi"
                  value={proformaInvoiceRef}
                  onChange={(e) => setProformaInvoiceRef(e.target.value)}
                  placeholder="PI-JDE-2026-01"
                />
              </FormField>
              <FormField id="ord-inv" label="Commercial Invoice Reference">
                <Input
                  id="ord-inv"
                  value={invoiceReference}
                  onChange={(e) => setInvoiceReference(e.target.value)}
                  placeholder="Optional"
                />
              </FormField>
              <FormField id="ord-eta" label="Expected Delivery Date">
                <Input
                  id="ord-eta"
                  type="date"
                  value={expectedDeliveryDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                />
              </FormField>
              <FormField id="ord-init-status" label="Initial Order Status">
                <Select
                  id="ord-init-status"
                  value={initialStatus}
                  onChange={(e) =>
                    setInitialStatus(
                      e.target.value as
                        | 'pending_confirmation'
                        | 'confirmed'
                        | 'advance_payment_pending',
                    )
                  }
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="advance_payment_pending">Advance Payment Pending</option>
                  <option value="pending_confirmation">Pending Confirmation</option>
                </Select>
              </FormField>
              <FormField id="ord-assign" label="Assign Trade / Operations Owner">
                <Select id="ord-assign" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                  <option value="">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.roleName})
                    </option>
                  ))}
                </Select>
              </FormField>
              <div className="sm:col-span-2 lg:col-span-3">
                <FormField id="ord-delivery" label="Delivery &amp; Packing Instructions">
                  <Textarea
                    id="ord-delivery"
                    rows={2}
                    value={deliveryTerms}
                    onChange={(e) => setDeliveryTerms(e.target.value)}
                    placeholder="Dispatch schedule, container load plan, SGS pre-shipment inspection notes..."
                  />
                </FormField>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <FormField id="ord-note" label="Internal Handoff Note">
                  <Textarea
                    id="ord-note"
                    rows={2}
                    value={internalNote}
                    onChange={(e) => setInternalNote(e.target.value)}
                  />
                </FormField>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end gap-3">
            <Button type="submit" disabled={submitting}>
              <CheckCircle2 className="h-4 w-4" />
              <span>{submitting ? 'Creating Order...' : 'Confirm & Convert Quotation to Order'}</span>
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleManualSubmit} className="space-y-6">
          <Card>
            <CardHeader>
              <span className="font-bold text-jd-navy">Buyer &amp; Trade Route Details</span>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField id="m-buyer" label="Buyer Company" required>
                <Select
                  id="m-buyer"
                  value={buyerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setBuyerId(id);
                    const b = buyers.find((x) => x.id === id);
                    if (b) {
                      setDestinationCountry(b.country);
                      setDestinationPort(b.destinationPorts[0] ?? 'Jebel Ali');
                      setCurrency(b.preferredCurrency);
                    }
                  }}
                >
                  <option value="">Select Buyer Company</option>
                  {buyers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.companyName} ({b.country})
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField id="m-cur" label="Currency" required>
                <Select
                  id="m-cur"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField id="m-inco" label="Incoterms" required>
                <Select
                  id="m-inco"
                  value={incoterm}
                  onChange={(e) => setIncoterm(e.target.value as IncotermCode)}
                >
                  {INCOTERMS.map((inc) => (
                    <option key={inc} value={inc}>
                      {inc}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField id="m-pol" label="Port of Loading" required>
                <Input
                  id="m-pol"
                  value={portOfLoading}
                  onChange={(e) => setPortOfLoading(e.target.value)}
                />
              </FormField>
              <FormField id="m-pod" label="Destination Port" required>
                <Input
                  id="m-pod"
                  value={destinationPort}
                  onChange={(e) => setDestinationPort(e.target.value)}
                />
              </FormField>
              <FormField id="m-country" label="Destination Country" required>
                <Input
                  id="m-country"
                  value={destinationCountry}
                  onChange={(e) => setDestinationCountry(e.target.value)}
                  placeholder="UAE"
                />
              </FormField>
              <FormField id="m-terms" label="Payment Terms" required>
                <Input
                  id="m-terms"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                />
              </FormField>
              <FormField id="m-po" label="PO Reference">
                <Input id="m-po" value={poReference} onChange={(e) => setPoReference(e.target.value)} />
              </FormField>
              <FormField id="m-status" label="Initial Status">
                <Select
                  id="m-status"
                  value={initialStatus}
                  onChange={(e) =>
                    setInitialStatus(
                      e.target.value as
                        | 'draft'
                        | 'pending_confirmation'
                        | 'confirmed'
                        | 'advance_payment_pending',
                    )
                  }
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="draft">Draft (Internal Only)</option>
                  <option value="pending_confirmation">Pending Confirmation</option>
                  <option value="advance_payment_pending">Advance Payment Pending</option>
                </Select>
              </FormField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between">
              <span className="font-bold text-jd-navy">Order Line Items ({items.length})</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    {
                      productId: '',
                      productName: '',
                      grade: '',
                      specifications: '',
                      packaging: '50kg PP Bags',
                      quantity: 25,
                      unit: 'MT',
                      unitPrice: 650,
                    },
                  ])
                }
              >
                <Plus className="h-4 w-4" />
                <span>Add Product Row</span>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {items.map((it, idx) => (
                <div key={idx} className="grid gap-3 rounded border border-slate-200 bg-jd-bg p-3 sm:grid-cols-6">
                  <div className="sm:col-span-2">
                    <FormField id={`m-prod-sel-${idx}`} label="Catalog Product">
                      <Select
                        id={`m-prod-sel-${idx}`}
                        value={it.productId}
                        onChange={(e) => selectCatalogProduct(idx, e.target.value)}
                      >
                        <option value="">Custom Commodity</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <FormField id={`m-prod-name-${idx}`} label="Commodity Name" required>
                      <Input
                        id={`m-prod-name-${idx}`}
                        value={it.productName}
                        onChange={(e) => updateItem(idx, { productName: e.target.value })}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <FormField id={`m-prod-grade-${idx}`} label="Grade" required>
                      <Input
                        id={`m-prod-grade-${idx}`}
                        value={it.grade}
                        onChange={(e) => updateItem(idx, { grade: e.target.value })}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <FormField id={`m-prod-pack-${idx}`} label="Packaging" required>
                      <Input
                        id={`m-prod-pack-${idx}`}
                        value={it.packaging}
                        onChange={(e) => updateItem(idx, { packaging: e.target.value })}
                      />
                    </FormField>
                  </div>
                  <FormField id={`m-prod-qty-${idx}`} label="Qty" required>
                    <Input
                      id={`m-prod-qty-${idx}`}
                      type="number"
                      step="0.01"
                      value={it.quantity}
                      onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                    />
                  </FormField>
                  <FormField id={`m-prod-unit-${idx}`} label="Unit" required>
                    <Input
                      id={`m-prod-unit-${idx}`}
                      value={it.unit}
                      onChange={(e) => updateItem(idx, { unit: e.target.value })}
                    />
                  </FormField>
                  <FormField id={`m-prod-price-${idx}`} label={`Unit Price (${currency})`} required>
                    <Input
                      id={`m-prod-price-${idx}`}
                      type="number"
                      step="0.01"
                      value={it.unitPrice}
                      onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                    />
                  </FormField>
                  <div className="flex items-end justify-between">
                    <div className="text-xs">
                      <span className="text-jd-ink/60">Line:</span>
                      <p className="font-mono font-bold text-jd-navy">
                        {formatMoney(round2(it.quantity * it.unitPrice), currency)}
                      </p>
                    </div>
                    {items.length > 1 ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}

              <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-4">
                <FormField id="m-pack-chg" label="Packaging Charges">
                  <Input
                    id="m-pack-chg"
                    type="number"
                    step="0.01"
                    value={packagingCharges}
                    onChange={(e) => setPackagingCharges(Number(e.target.value))}
                  />
                </FormField>
                <FormField id="m-frt-chg" label="Freight Charges">
                  <Input
                    id="m-frt-chg"
                    type="number"
                    step="0.01"
                    value={freightCharges}
                    onChange={(e) => setFreightCharges(Number(e.target.value))}
                  />
                </FormField>
                <FormField id="m-ins-chg" label="Insurance Charges">
                  <Input
                    id="m-ins-chg"
                    type="number"
                    step="0.01"
                    value={insuranceCharges}
                    onChange={(e) => setInsuranceCharges(Number(e.target.value))}
                  />
                </FormField>
                <div className="rounded-2xl border border-jd-border bg-gradient-to-br from-jd-ice to-white p-3.5 text-jd-deep shadow-card">
                  <p className="text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                    Order Total Preview
                  </p>
                  <p className="font-mono text-lg font-extrabold text-jd-deep">
                    {formatMoney(manualTotal, currency)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={submitting}>
              <Plus className="h-4 w-4" />
              <span>{submitting ? 'Creating Order...' : 'Create Manual Export Order'}</span>
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function AdminCreateOrderPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading order builder..." />}>
      <CreateOrderContent />
    </Suspense>
  );
}

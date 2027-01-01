'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { createApiClient, ApiClientError } from '@jd/api-client';
import {
  CURRENCIES,
  INCOTERMS,
  type CurrencyCode,
  type IncotermCode,
  type QuotationDto,
  type RfqDto,
} from '@jd/shared';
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
import type { AdminProductDto } from '@/lib/cms-types';
import type { AdminBuyerDto } from '@/lib/crm-types';
import { formatMoney, round2 } from '@/lib/rfq-quotation-types';

export interface QuotationBuilderItemRow {
  productId: string | null;
  productName: string;
  grade: string;
  specifications: string;
  packaging: string;
  quantity: string;
  unit: string;
  unitPrice: string;
}

export interface OtherChargeRow {
  label: string;
  amount: string;
}

export interface QuotationFormBuilderProps {
  mode: 'create' | 'edit' | 'revise';
  existingQuotation?: QuotationDto;
  initialRfq?: RfqDto | null;
  initialBuyerId?: string;
  disabled?: boolean;
  onSuccess: (saved: QuotationDto) => void;
  onCancel?: () => void;
}

function defaultValidUntilDate(): string {
  const d = new Date(Date.now() + 14 * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function QuotationFormBuilder({
  mode,
  existingQuotation,
  initialRfq,
  initialBuyerId,
  disabled = false,
  onSuccess,
  onCancel,
}: QuotationFormBuilderProps) {
  const { pushToast } = useToast();

  const [buyers, setBuyers] = useState<AdminBuyerDto[]>([]);
  const [products, setProducts] = useState<AdminProductDto[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [buyerId, setBuyerId] = useState<string>(
    existingQuotation?.buyer.id ?? initialRfq?.buyer.id ?? initialBuyerId ?? '',
  );
  const [rfqId] = useState<string | null>(
    existingQuotation?.rfq?.id ?? initialRfq?.id ?? null,
  );
  const [enquiryId] = useState<string | null>(
    existingQuotation?.enquiry?.id ?? initialRfq?.enquiry?.id ?? null,
  );

  const [items, setItems] = useState<QuotationBuilderItemRow[]>(() => {
    if (existingQuotation) {
      return existingQuotation.items.map((it) => ({
        productId: it.productId,
        productName: it.productName,
        grade: it.grade,
        specifications: it.specifications ?? '',
        packaging: it.packaging,
        quantity: String(it.quantity),
        unit: it.unit,
        unitPrice: String(it.unitPrice),
      }));
    }
    if (initialRfq && initialRfq.items.length > 0) {
      return initialRfq.items.map((it) => ({
        productId: it.productId,
        productName: it.productName,
        grade: it.grade,
        specifications: it.specifications ?? '',
        packaging: it.packagingRequirement || '25 kg PP Woven Bags',
        quantity: String(it.quantity),
        unit: it.unit || 'MT',
        unitPrice: '0',
      }));
    }
    return [
      {
        productId: null,
        productName: '1121 Steam Basmati Rice',
        grade: 'Export Grade A',
        specifications: 'Moisture max 12.5%, broken max 1%',
        packaging: '25 kg PP Woven Bags',
        quantity: '25',
        unit: 'MT',
        unitPrice: '1050',
      },
    ];
  });

  const [currency, setCurrency] = useState<CurrencyCode>(
    existingQuotation?.currency ?? 'USD',
  );
  const [packagingCharges, setPackagingCharges] = useState<string>(
    existingQuotation ? String(existingQuotation.packagingCharges) : '0',
  );
  const [freightCharges, setFreightCharges] = useState<string>(
    existingQuotation ? String(existingQuotation.freightCharges) : '0',
  );
  const [insuranceCharges, setInsuranceCharges] = useState<string>(
    existingQuotation ? String(existingQuotation.insuranceCharges) : '0',
  );
  const [otherCharges, setOtherCharges] = useState<OtherChargeRow[]>(
    existingQuotation
      ? existingQuotation.otherCharges.map((c) => ({ label: c.label, amount: String(c.amount) }))
      : [],
  );

  const [incoterm, setIncoterm] = useState<IncotermCode>(
    existingQuotation?.incoterm ?? initialRfq?.incoterm ?? 'CIF',
  );
  const [portOfLoading, setPortOfLoading] = useState<string>(
    existingQuotation?.portOfLoading ?? 'Mundra Port, India',
  );
  const [destinationPort, setDestinationPort] = useState<string>(
    existingQuotation?.destinationPort ?? initialRfq?.destinationPort ?? 'Jebel Ali',
  );
  const [paymentTerms, setPaymentTerms] = useState<string>(
    existingQuotation?.paymentTerms ??
      initialRfq?.paymentPreferences ??
      '30% Advance TT, 70% Against Copy of Bill of Lading',
  );
  const [validUntil, setValidUntil] = useState<string>(
    existingQuotation ? existingQuotation.validUntil.slice(0, 10) : defaultValidUntilDate(),
  );
  const [notes, setNotes] = useState<string>(existingQuotation?.notes ?? '');
  const [termsAndConditions, setTermsAndConditions] = useState<string>(
    existingQuotation?.termsAndConditions ??
      '1. Subject to vessel space availability at loading port.\n2. Pre-shipment SGS / Intertek quality certificate arranged upon request.',
  );
  const [internalNotes, setInternalNotes] = useState<string>(
    existingQuotation?.internalNotes ?? '',
  );
  const [revisionNote, setRevisionNote] = useState<string>('');

  useEffect(() => {
    const api = createApiClient();
    Promise.all([
      api.requestPaginated<AdminBuyerDto[]>('/admin/crm/buyers?limit=100'),
      api.request<AdminProductDto[]>('/admin/products?limit=50&status=published'),
    ])
      .then(([bRes, pList]) => {
        setBuyers(bRes.data);
        setProducts(pList);
        if (!buyerId && bRes.data.length > 0 && mode === 'create' && !initialRfq) {
          setBuyerId(bRes.data[0]!.id);
        }
      })
      .catch(() => {
        // non-blocking
      });
  }, [buyerId, initialRfq, mode]);

  function handleSelectCatalogueProduct(rowIdx: number, productId: string) {
    const prod = products.find((p) => p.id === productId);
    if (!prod) {
      setItems((prev) =>
        prev.map((r, i) => (i === rowIdx ? { ...r, productId: null } : r)),
      );
      return;
    }
    const firstVar = prod.varieties?.[0];
    setItems((prev) =>
      prev.map((r, i) =>
        i === rowIdx
          ? {
              ...r,
              productId: prod.id,
              productName: prod.name,
              grade: firstVar?.grade || prod.grades?.[0] || 'Standard Export Grade',
              specifications: firstVar
                ? `Moisture max ${firstVar.moistureMax}${firstVar.brokenMax ? `, Broken max ${firstVar.brokenMax}` : ''}${firstVar.proteinMin ? `, Protein min ${firstVar.proteinMin}` : ''}`
                : prod.shortDescription.slice(0, 200),
              packaging: prod.packagingOptions?.[0] || r.packaging,
              unit: prod.moq?.unit || r.unit,
            }
          : r,
      ),
    );
  }

  const parsedLines = items.map((row) => {
    const qty = Number(row.quantity) || 0;
    const price = Number(row.unitPrice) || 0;
    return {
      ...row,
      qtyNum: qty,
      priceNum: price,
      lineTotal: round2(qty * price),
    };
  });

  const subtotal = round2(parsedLines.reduce((acc, r) => acc + r.lineTotal, 0));
  const packAmt = round2(Number(packagingCharges) || 0);
  const freightAmt = round2(Number(freightCharges) || 0);
  const insAmt = round2(Number(insuranceCharges) || 0);
  const otherAmt = round2(
    otherCharges.reduce((acc, c) => acc + (Number(c.amount) || 0), 0),
  );
  const chargesTotal = round2(packAmt + freightAmt + insAmt + otherAmt);
  const grandTotal = round2(subtotal + chargesTotal);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (disabled) return;
    if (!buyerId && mode === 'create') {
      pushToast({ title: 'Select a Buyer Profile', tone: 'warning' });
      return;
    }
    if (mode === 'revise' && revisionNote.trim().length < 3) {
      pushToast({
        title: 'Revision Note Required',
        message: 'Explain what changed in this revision (at least 3 characters).',
        tone: 'warning',
      });
      return;
    }

    setSubmitting(true);
    try {
      const api = createApiClient();
      const basePayload = {
        items: items.map((it) => ({
          productId: it.productId || null,
          productName: it.productName.trim(),
          grade: it.grade.trim(),
          specifications: it.specifications.trim() || undefined,
          packaging: it.packaging.trim(),
          quantity: Number(it.quantity),
          unit: it.unit.trim() || 'MT',
          unitPrice: Number(it.unitPrice),
        })),
        currency,
        packagingCharges: packAmt,
        freightCharges: freightAmt,
        insuranceCharges: insAmt,
        otherCharges: otherCharges
          .filter((c) => c.label.trim())
          .map((c) => ({ label: c.label.trim(), amount: round2(Number(c.amount) || 0) })),
        incoterm,
        portOfLoading: portOfLoading.trim(),
        destinationPort: destinationPort.trim(),
        paymentTerms: paymentTerms.trim(),
        validUntil: new Date(`${validUntil}T23:59:59.000Z`).toISOString(),
        notes: notes.trim() || undefined,
        termsAndConditions: termsAndConditions.trim() || undefined,
        internalNotes: internalNotes.trim() || undefined,
      };

      let saved: QuotationDto;
      if (mode === 'create') {
        saved = await api.request<QuotationDto>('/admin/quotations', {
          method: 'POST',
          body: JSON.stringify({
            ...basePayload,
            buyerId,
            rfqId,
            enquiryId,
          }),
        });
        pushToast({
          title: 'Quotation Draft Created',
          message: `${saved.quoteNumber} calculated and stored in MongoDB.`,
          tone: 'success',
        });
      } else if (mode === 'edit' && existingQuotation) {
        saved = await api.request<QuotationDto>(`/admin/quotations/${existingQuotation.id}`, {
          method: 'PATCH',
          body: JSON.stringify(basePayload),
        });
        pushToast({
          title: 'Draft Updated',
          message: `${saved.quoteNumber} totals verified server-side.`,
          tone: 'success',
        });
      } else if (mode === 'revise' && existingQuotation) {
        saved = await api.request<QuotationDto>(
          `/admin/quotations/${existingQuotation.id}/revise`,
          {
            method: 'POST',
            body: JSON.stringify({
              ...basePayload,
              revisionNote: revisionNote.trim(),
            }),
          },
        );
        pushToast({
          title: `Revision #${saved.revisionNumber} Drafted`,
          message: `Prior sent revision snapshot preserved immutably.`,
          tone: 'success',
        });
      } else {
        throw new Error('Invalid builder mode');
      }

      onSuccess(saved);
    } catch (err) {
      pushToast({
        title: 'Save Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save quotation',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {mode === 'revise' ? (
        <Card surface="ice">
          <CardContent className="p-4">
            <FormField
              id="rev-note"
              label="Revision Summary Note (Saved into Immutable Revision History)"
              required
            >
              <Input
                id="rev-note"
                required
                value={revisionNote}
                onChange={(e) => setRevisionNote(e.target.value)}
                placeholder="e.g., Adjusted sea freight per updated vessel quote and revised FOB/CIF parity"
              />
            </FormField>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <span className="font-bold text-jd-navy">Buyer &amp; Logistics Terms</span>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField id="qt-buyer" label="Buyer Company" required>
            <Select
              id="qt-buyer"
              disabled={disabled || mode !== 'create' || Boolean(initialRfq)}
              value={buyerId}
              onChange={(e) => setBuyerId(e.target.value)}
            >
              <option value="">Select Buyer...</option>
              {buyers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.companyName} ({b.country})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField id="qt-currency" label="Quotation Currency" required>
            <Select
              id="qt-currency"
              disabled={disabled}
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

          <FormField id="qt-incoterm" label="Incoterms" required>
            <Select
              id="qt-incoterm"
              disabled={disabled}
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

          <FormField id="qt-pol" label="Port of Loading" required>
            <Input
              id="qt-pol"
              disabled={disabled}
              required
              value={portOfLoading}
              onChange={(e) => setPortOfLoading(e.target.value)}
            />
          </FormField>

          <FormField id="qt-pod" label="Destination Port" required>
            <Input
              id="qt-pod"
              disabled={disabled}
              required
              value={destinationPort}
              onChange={(e) => setDestinationPort(e.target.value)}
            />
          </FormField>

          <FormField id="qt-valid" label="Valid Until" required>
            <Input
              id="qt-valid"
              type="date"
              disabled={disabled}
              required
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
            />
          </FormField>
        </CardContent>
      </Card>

      {/* Commodity Line Items */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-jd-navy">
            Commodity Line Items ({items.length})
          </span>
          {!disabled ? (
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
                    packaging: '50 kg PP Woven Bags',
                    quantity: '25',
                    unit: 'MT',
                    unitPrice: '580',
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Product Line</span>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {items.map((row, idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-jd-navy uppercase">
                  Line Item #{idx + 1} — Subtotal:{' '}
                  <span className="font-mono text-jd-blue">
                    {formatMoney(parsedLines[idx]?.lineTotal ?? 0, currency)}
                  </span>
                </span>
                {!disabled && items.length > 1 ? (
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

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <FormField id={`item-cat-${idx}`} label="Pick Catalogue Product (Optional)">
                  <Select
                    id={`item-cat-${idx}`}
                    disabled={disabled}
                    value={row.productId ?? ''}
                    onChange={(e) => handleSelectCatalogueProduct(idx, e.target.value)}
                  >
                    <option value="">Custom / Manual Entry</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField id={`item-name-${idx}`} label="Commodity Name" required>
                  <Input
                    id={`item-name-${idx}`}
                    disabled={disabled}
                    required
                    value={row.productName}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, productName: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>

                <FormField id={`item-grade-${idx}`} label="Grade / Variety" required>
                  <Input
                    id={`item-grade-${idx}`}
                    disabled={disabled}
                    required
                    value={row.grade}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, grade: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <FormField id={`item-pack-${idx}`} label="Packaging" required>
                  <Input
                    id={`item-pack-${idx}`}
                    disabled={disabled}
                    required
                    value={row.packaging}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, packaging: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>

                <FormField id={`item-qty-${idx}`} label="Quantity" required>
                  <Input
                    id={`item-qty-${idx}`}
                    type="number"
                    step="0.01"
                    min="0.01"
                    disabled={disabled}
                    required
                    value={row.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>

                <FormField id={`item-unit-${idx}`} label="Unit" required>
                  <Input
                    id={`item-unit-${idx}`}
                    disabled={disabled}
                    required
                    value={row.unit}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>

                <FormField id={`item-price-${idx}`} label={`Unit Price (${currency})`} required>
                  <Input
                    id={`item-price-${idx}`}
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={disabled}
                    required
                    value={row.unitPrice}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, unitPrice: e.target.value } : r)),
                      )
                    }
                  />
                </FormField>
              </div>

              <FormField id={`item-specs-${idx}`} label="Technical Specifications / Tolerances">
                <Input
                  id={`item-specs-${idx}`}
                  disabled={disabled}
                  value={row.specifications}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, specifications: e.target.value } : r,
                      ),
                    )
                  }
                  placeholder="Moisture, broken %, protein min, admixture..."
                />
              </FormField>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Commercial Charges & Server-Validated Total */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <span className="font-bold text-jd-navy">Commercial Charges &amp; Add-Ons</span>
            {!disabled ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setOtherCharges((prev) => [...prev, { label: 'SGS Inspection Fee', amount: '250' }])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Charge</span>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="chg-pack" label={`Packaging (${currency})`}>
                <Input
                  id="chg-pack"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={disabled}
                  value={packagingCharges}
                  onChange={(e) => setPackagingCharges(e.target.value)}
                />
              </FormField>
              <FormField id="chg-freight" label={`Freight (${currency})`}>
                <Input
                  id="chg-freight"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={disabled}
                  value={freightCharges}
                  onChange={(e) => setFreightCharges(e.target.value)}
                />
              </FormField>
              <FormField id="chg-ins" label={`Insurance (${currency})`}>
                <Input
                  id="chg-ins"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={disabled}
                  value={insuranceCharges}
                  onChange={(e) => setInsuranceCharges(e.target.value)}
                />
              </FormField>
            </div>

            {otherCharges.map((chg, idx) => (
              <div key={idx} className="grid items-end gap-2 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <Input
                    aria-label="Custom charge label"
                    disabled={disabled}
                    value={chg.label}
                    onChange={(e) =>
                      setOtherCharges((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c)),
                      )
                    }
                    placeholder="Charge description"
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    aria-label="Custom charge amount"
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={disabled}
                    value={chg.amount}
                    onChange={(e) =>
                      setOtherCharges((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, amount: e.target.value } : c)),
                      )
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  {!disabled ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setOtherCharges((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-700" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}

            <div className="mt-4 space-y-1.5 rounded-2xl border border-jd-border bg-gradient-to-br from-jd-ice/80 to-white p-5 text-sm text-jd-deep shadow-card">
              <div className="flex justify-between text-jd-muted">
                <span>Commodity Subtotal:</span>
                <span className="font-mono font-semibold text-jd-deep">
                  {formatMoney(subtotal, currency)}
                </span>
              </div>
              <div className="flex justify-between text-jd-muted">
                <span>Total Additional Charges:</span>
                <span className="font-mono font-semibold text-jd-deep">
                  {formatMoney(chargesTotal, currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-jd-border pt-2.5 text-base font-extrabold text-jd-deep">
                <span>Quotation Grand Total:</span>
                <span className="font-mono text-jd-blue">{formatMoney(grandTotal, currency)}</span>
              </div>
              <p className="text-[11px] text-jd-muted">
                All line &amp; offer totals are re-validated and locked server-side on save.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <span className="font-bold text-jd-navy">Payment, Notes &amp; Terms</span>
          </CardHeader>
          <CardContent className="space-y-3">
            <FormField id="qt-pay" label="Payment Terms" required>
              <Input
                id="qt-pay"
                disabled={disabled}
                required
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
              />
            </FormField>
            <FormField id="qt-notes" label="Buyer-Facing Commercial Notes">
              <Textarea
                id="qt-notes"
                rows={2}
                disabled={disabled}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery window, private label requirements, container loading notes..."
              />
            </FormField>
            <FormField id="qt-tc" label="Terms & Conditions (Included in Quotation PDF)">
              <Textarea
                id="qt-tc"
                rows={3}
                disabled={disabled}
                value={termsAndConditions}
                onChange={(e) => setTermsAndConditions(e.target.value)}
              />
            </FormField>
            <FormField id="qt-int" label="Internal Costing Notes (Never shown to Buyer or PDF)">
              <Textarea
                id="qt-int"
                rows={2}
                disabled={disabled}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Internal margin benchmark or freight carrier reference..."
              />
            </FormField>
          </CardContent>
        </Card>
      </div>

      {!disabled ? (
        <div className="flex flex-wrap justify-end gap-3">
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
          <Button type="submit" disabled={submitting}>
            <Save className="h-4 w-4" />
            <span>
              {submitting
                ? 'Saving...'
                : mode === 'create'
                  ? 'Create Quotation Draft'
                  : mode === 'revise'
                    ? 'Create Revision Draft'
                    : 'Save Draft Changes'}
            </span>
          </Button>
        </div>
      ) : null}
    </form>
  );
}

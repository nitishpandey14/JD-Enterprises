'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Anchor,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  MapPin,
  Plus,
  Save,
  Ship,
  Upload,
} from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import {
  DOCUMENT_CHECKLIST_STATUSES,
  DOCUMENT_VISIBILITIES,
  SHIPMENT_STATUS_LABELS,
  SHIPMENT_TRANSITION_MAP,
  type DocumentChecklistStatus,
  type DocumentVisibility,
  type ShipmentDto,
  type ShipmentStatus,
} from '@jd/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  Select,
  Textarea,
  useToast,
} from '@jd/ui';
import {
  CHECKLIST_STATUS_TONES,
  downloadAdminBinary,
  formatBytes,
  formatChecklistStatus,
  formatDateTime,
  formatShipmentStatus,
  SHIPMENT_STATUS_TONES,
} from '@/lib/shipment-types';

function toDateInput(iso?: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export default function AdminShipmentDetailPage() {
  const params = useParams<{ id: string }>();
  const shipmentId = String(params.id);
  const { pushToast } = useToast();

  const [shipment, setShipment] = useState<ShipmentDto | null>(null);
  const [loading, setLoading] = useState(true);

  // Logistics form state
  const [portOfLoading, setPortOfLoading] = useState('');
  const [destinationPort, setDestinationPort] = useState('');
  const [shippingLine, setShippingLine] = useState('');
  const [vesselName, setVesselName] = useState('');
  const [voyageNumber, setVoyageNumber] = useState('');
  const [bookingReference, setBookingReference] = useState('');
  const [containerType, setContainerType] = useState('');
  const [containerNumbersText, setContainerNumbersText] = useState('');
  const [sealNumbersText, setSealNumbersText] = useState('');
  const [billOfLadingNumber, setBillOfLadingNumber] = useState('');
  const [trackingReference, setTrackingReference] = useState('');
  const [packagesCount, setPackagesCount] = useState('');
  const [netWeightKg, setNetWeightKg] = useState('');
  const [grossWeightKg, setGrossWeightKg] = useState('');
  const [estimatedDeparture, setEstimatedDeparture] = useState('');
  const [estimatedArrival, setEstimatedArrival] = useState('');
  const [siNotes, setSiNotes] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);

  // Status transition
  const [nextStatus, setNextStatus] = useState<ShipmentStatus | ''>('');
  const [statusLocation, setStatusLocation] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Milestone form
  const [msCode, setMsCode] = useState('GATE_IN');
  const [msTitle, setMsTitle] = useState('');
  const [msLocation, setMsLocation] = useState('');
  const [msNotes, setMsNotes] = useState('');
  const [addingMilestone, setAddingMilestone] = useState(false);

  // PDF generation options
  const [hsCode, setHsCode] = useState('');
  const [notifyParty, setNotifyParty] = useState('');
  const [marksAndNumbers, setMarksAndNumbers] = useState('');
  const [pdfVisibility, setPdfVisibility] = useState<DocumentVisibility>('buyer_authorized');
  const [generatingDocType, setGeneratingDocType] = useState<string | null>(null);

  // Note form
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [uploadingCode, setUploadingCode] = useState<string | null>(null);

  const hydrate = useCallback((sh: ShipmentDto) => {
    setShipment(sh);
    setPortOfLoading(sh.portOfLoading);
    setDestinationPort(sh.destinationPort);
    setShippingLine(sh.shippingLine || '');
    setVesselName(sh.vesselName || '');
    setVoyageNumber(sh.voyageNumber || '');
    setBookingReference(sh.bookingReference || '');
    setContainerType(sh.containerType || '');
    setContainerNumbersText(sh.containerNumbers.join(', '));
    setSealNumbersText(sh.sealNumbers.join(', '));
    setBillOfLadingNumber(sh.billOfLadingNumber || '');
    setTrackingReference(sh.trackingReference || '');
    setPackagesCount(sh.packagesCount !== null ? String(sh.packagesCount) : '');
    setNetWeightKg(sh.netWeightKg !== null ? String(sh.netWeightKg) : '');
    setGrossWeightKg(sh.grossWeightKg !== null ? String(sh.grossWeightKg) : '');
    setEstimatedDeparture(toDateInput(sh.estimatedDeparture));
    setEstimatedArrival(toDateInput(sh.estimatedArrival));
    setSiNotes(sh.shippingInstructionsNotes || '');
    const allowed = SHIPMENT_TRANSITION_MAP[sh.status] ?? [];
    setNextStatus(allowed[0] ?? '');
  }, []);

  const loadShipment = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient();
      const data = await api.request<ShipmentDto>(`/admin/shipments/${shipmentId}`, {
        cache: 'no-store',
      });
      hydrate(data);
    } catch (err) {
      pushToast({
        title: 'Unable to load shipment',
        message: err instanceof ApiClientError ? err.message : 'Shipment unavailable',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [hydrate, pushToast, shipmentId]);

  useEffect(() => {
    void loadShipment();
  }, [loadShipment]);

  async function handleSaveLogistics(e: FormEvent) {
    e.preventDefault();
    if (!shipment) return;
    setSavingDetails(true);
    try {
      const splitTokens = (raw: string) =>
        raw
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);

      const api = createApiClient();
      const updated = await api.request<ShipmentDto>(`/admin/shipments/${shipment.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          portOfLoading: portOfLoading.trim(),
          destinationPort: destinationPort.trim(),
          shippingLine: shippingLine.trim() || undefined,
          vesselName: vesselName.trim() || undefined,
          voyageNumber: voyageNumber.trim() || undefined,
          bookingReference: bookingReference.trim() || undefined,
          containerType: containerType.trim() || undefined,
          containerNumbers: splitTokens(containerNumbersText),
          sealNumbers: splitTokens(sealNumbersText),
          billOfLadingNumber: billOfLadingNumber.trim() || undefined,
          trackingReference: trackingReference.trim() || undefined,
          packagesCount: packagesCount ? Number(packagesCount) : null,
          netWeightKg: netWeightKg ? Number(netWeightKg) : null,
          grossWeightKg: grossWeightKg ? Number(grossWeightKg) : null,
          estimatedDeparture: estimatedDeparture
            ? new Date(estimatedDeparture).toISOString()
            : null,
          estimatedArrival: estimatedArrival ? new Date(estimatedArrival).toISOString() : null,
          shippingInstructionsNotes: siNotes.trim() || undefined,
        }),
      });
      hydrate(updated);
      pushToast({ title: 'Shipment Logistics Saved', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Save Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to update shipment',
        tone: 'error',
      });
    } finally {
      setSavingDetails(false);
    }
  }

  async function handleTransitionStatus(e: FormEvent) {
    e.preventDefault();
    if (!shipment || !nextStatus) return;
    setUpdatingStatus(true);
    try {
      const api = createApiClient();
      const updated = await api.request<ShipmentDto>(`/admin/shipments/${shipment.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          location: statusLocation.trim() || undefined,
          note: statusNote.trim() || undefined,
          notifyBuyer: true,
          syncOrderStatus: true,
        }),
      });
      hydrate(updated);
      setStatusLocation('');
      setStatusNote('');
      pushToast({
        title: `Shipment Moved to ${SHIPMENT_STATUS_LABELS[nextStatus]}`,
        message: 'Milestone recorded and buyer notification queued.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Status Update Failed',
        message: err instanceof ApiClientError ? err.message : 'Invalid transition',
        tone: 'error',
      });
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleAddMilestone(e: FormEvent) {
    e.preventDefault();
    if (!shipment || !msTitle.trim()) return;
    setAddingMilestone(true);
    try {
      const api = createApiClient();
      const updated = await api.request<ShipmentDto>(
        `/admin/shipments/${shipment.id}/milestones`,
        {
          method: 'POST',
          body: JSON.stringify({
            code: msCode.trim() || 'MILESTONE',
            title: msTitle.trim(),
            location: msLocation.trim() || undefined,
            notes: msNotes.trim() || undefined,
            notifyBuyer: true,
          }),
        },
      );
      hydrate(updated);
      setMsTitle('');
      setMsLocation('');
      setMsNotes('');
      pushToast({ title: 'Shipping Milestone Recorded', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Milestone Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save milestone',
        tone: 'error',
      });
    } finally {
      setAddingMilestone(false);
    }
  }

  async function handleGeneratePdf(
    docType: 'commercial_invoice' | 'packing_list' | 'shipping_instructions',
  ) {
    if (!shipment) return;
    setGeneratingDocType(docType);
    try {
      const api = createApiClient();
      const res = await api.request<{
        shipment: ShipmentDto;
        documentId: string;
        documentNumber: string;
        filename: string;
      }>(`/admin/shipments/${shipment.id}/pdfs/${docType}`, {
        method: 'POST',
        body: JSON.stringify({
          visibility:
            docType === 'shipping_instructions' && pdfVisibility === 'buyer_authorized'
              ? 'admin_only'
              : pdfVisibility,
          hsCode: hsCode.trim() || undefined,
          notifyParty: notifyParty.trim() || undefined,
          marksAndNumbers: marksAndNumbers.trim() || undefined,
          specialInstructions: siNotes.trim() || undefined,
        }),
      });
      hydrate(res.shipment);
      pushToast({
        title: `${res.documentNumber} PDF Generated`,
        message: `${res.filename} stored privately and linked to export checklist.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'PDF Generation Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to generate PDF',
        tone: 'error',
      });
    } finally {
      setGeneratingDocType(null);
    }
  }

  async function handleChecklistStatusChange(
    itemCode: string,
    status: DocumentChecklistStatus,
  ) {
    if (!shipment) return;
    try {
      const api = createApiClient();
      const updated = await api.request<ShipmentDto>(
        `/admin/shipments/${shipment.id}/checklist/${itemCode}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
      );
      hydrate(updated);
      pushToast({ title: 'Checklist Status Updated', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Checklist Update Failed',
        message: err instanceof ApiClientError ? err.message : 'Action failed',
        tone: 'error',
      });
    }
  }

  async function handleUploadChecklistDoc(
    itemCode: string,
    category: string,
    label: string,
    e: ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    if (!file || !shipment) return;
    setUploadingCode(itemCode);
    try {
      const api = createApiClient();
      const body = new FormData();
      body.append('file', file);
      body.append('title', `${label} (${shipment.shipmentNumber})`);
      body.append('category', category);
      body.append('visibility', 'buyer_authorized');
      body.append('shipmentId', shipment.id);
      body.append('checklistItemCode', itemCode);
      body.append('checklistStatus', 'submitted');

      await api.request('/admin/documents/upload', { method: 'POST', body });
      pushToast({
        title: `${label} Uploaded`,
        message: 'Linked directly to shipment checklist.',
        tone: 'success',
      });
      await loadShipment();
    } catch (err) {
      pushToast({
        title: 'Upload Failed',
        message: err instanceof ApiClientError ? err.message : 'Invalid file',
        tone: 'error',
      });
    } finally {
      setUploadingCode(null);
      e.target.value = '';
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!shipment || !noteInput.trim()) return;
    setSavingNote(true);
    try {
      const api = createApiClient();
      const updated = await api.request<ShipmentDto>(`/admin/shipments/${shipment.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteInput.trim() }),
      });
      hydrate(updated);
      setNoteInput('');
      pushToast({ title: 'Internal Note Added', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Note Failed',
        message: err instanceof ApiClientError ? err.message : 'Unable to save note',
        tone: 'error',
      });
    } finally {
      setSavingNote(false);
    }
  }

  if (loading) return <LoadingState label="Loading shipment workbench..." />;
  if (!shipment) {
    return (
      <EmptyState
        title="Shipment not found"
        description="The requested shipment does not exist or could not be loaded."
      />
    );
  }

  const allowedTransitions = SHIPMENT_TRANSITION_MAP[shipment.status] ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-jd-border pb-5">
        <div>
          <Link
            href="/shipments"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Shipments</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-extrabold text-jd-deep">
              {shipment.shipmentNumber}
            </h1>
            <Badge tone={SHIPMENT_STATUS_TONES[shipment.status]}>
              {formatShipmentStatus(shipment.status)}
            </Badge>
            <Link href={`/orders/${shipment.order.id}`}>
              <Badge tone="ice">Order: {shipment.order.orderNumber}</Badge>
            </Link>
          </div>
          <p className="mt-1 text-sm text-jd-muted">
            Buyer:{' '}
            <Link
              href={`/crm/buyers/${shipment.buyer.id}`}
              className="font-bold text-jd-blue hover:underline"
            >
              {shipment.buyer.companyName}
            </Link>{' '}
            ({shipment.buyer.country}) &bull; {shipment.portOfLoading} &rarr;{' '}
            {shipment.destinationPort}
          </p>
        </div>
      </div>

      {/* Stage Transition Bar */}
      {allowedTransitions.length > 0 ? (
        <Card surface="ice">
          <CardContent className="p-4">
            <form onSubmit={handleTransitionStatus} className="grid gap-3 md:grid-cols-4">
              <FormField id="tr-status" label="Advance Shipment Stage">
                <Select
                  id="tr-status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as ShipmentStatus)}
                >
                  {allowedTransitions.map((st) => (
                    <option key={st} value={st}>
                      {SHIPMENT_STATUS_LABELS[st]}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField id="tr-loc" label="Port / Terminal Location">
                <Input
                  id="tr-loc"
                  value={statusLocation}
                  onChange={(e) => setStatusLocation(e.target.value)}
                  placeholder="e.g., Nhava Sheva GTI Terminal"
                />
              </FormField>
              <FormField id="tr-note" label="Milestone / Event Remark">
                <Input
                  id="tr-note"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Container gated in / B/L issued..."
                />
              </FormField>
              <div className="flex items-end">
                <Button type="submit" disabled={updatingStatus} className="w-full">
                  {updatingStatus ? 'Updating Stage...' : 'Update Stage & Notify Buyer'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Vessel, Container & Weights Form */}
        <Card surface="dimensional" className="lg:col-span-7">
          <CardHeader>
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <Ship className="h-4 w-4 text-jd-blue" />
              Carrier, Container &amp; B/L Details
            </span>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveLogistics} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="ed-pol" label="Port of Loading (POL)" required>
                  <Input
                    id="ed-pol"
                    value={portOfLoading}
                    onChange={(e) => setPortOfLoading(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="ed-pod" label="Destination Port (POD)" required>
                  <Input
                    id="ed-pod"
                    value={destinationPort}
                    onChange={(e) => setDestinationPort(e.target.value)}
                    required
                  />
                </FormField>
                <FormField id="ed-line" label="Shipping Line">
                  <Input
                    id="ed-line"
                    value={shippingLine}
                    onChange={(e) => setShippingLine(e.target.value)}
                  />
                </FormField>
                <FormField id="ed-vessel" label="Vessel Name">
                  <Input
                    id="ed-vessel"
                    value={vesselName}
                    onChange={(e) => setVesselName(e.target.value)}
                  />
                </FormField>
                <FormField id="ed-voyage" label="Voyage Number">
                  <Input
                    id="ed-voyage"
                    value={voyageNumber}
                    onChange={(e) => setVoyageNumber(e.target.value)}
                  />
                </FormField>
                <FormField id="ed-bl" label="Bill of Lading (B/L) No.">
                  <Input
                    id="ed-bl"
                    value={billOfLadingNumber}
                    onChange={(e) => setBillOfLadingNumber(e.target.value)}
                    placeholder="MEDUBH123456"
                  />
                </FormField>
                <FormField id="ed-cnums" label="Container Number(s)">
                  <Input
                    id="ed-cnums"
                    value={containerNumbersText}
                    onChange={(e) => setContainerNumbersText(e.target.value)}
                    placeholder="MSCU1234567"
                  />
                </FormField>
                <FormField id="ed-seals" label="Seal Number(s)">
                  <Input
                    id="ed-seals"
                    value={sealNumbersText}
                    onChange={(e) => setSealNumbersText(e.target.value)}
                    placeholder="SL990112"
                  />
                </FormField>
                <FormField id="ed-track" label="Tracking Reference">
                  <Input
                    id="ed-track"
                    value={trackingReference}
                    onChange={(e) => setTrackingReference(e.target.value)}
                  />
                </FormField>
                <FormField id="ed-pkgs" label="Packages / Bags Count">
                  <Input
                    id="ed-pkgs"
                    type="number"
                    min={0}
                    value={packagesCount}
                    onChange={(e) => setPackagesCount(e.target.value)}
                  />
                </FormField>
                <FormField id="ed-nwt" label="Net Weight (kg)">
                  <Input
                    id="ed-nwt"
                    type="number"
                    step="0.01"
                    min={0}
                    value={netWeightKg}
                    onChange={(e) => setNetWeightKg(e.target.value)}
                  />
                </FormField>
                <FormField id="ed-gwt" label="Gross Weight (kg)">
                  <Input
                    id="ed-gwt"
                    type="number"
                    step="0.01"
                    min={0}
                    value={grossWeightKg}
                    onChange={(e) => setGrossWeightKg(e.target.value)}
                  />
                </FormField>
                <FormField id="ed-etd" label="Estimated Departure (ETD)">
                  <Input
                    id="ed-etd"
                    type="date"
                    value={estimatedDeparture}
                    onChange={(e) => setEstimatedDeparture(e.target.value)}
                  />
                </FormField>
                <FormField id="ed-eta" label="Estimated Arrival (ETA)">
                  <Input
                    id="ed-eta"
                    type="date"
                    value={estimatedArrival}
                    onChange={(e) => setEstimatedArrival(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField id="ed-si" label="Shipping Instructions Remarks">
                <Textarea
                  id="ed-si"
                  rows={2}
                  value={siNotes}
                  onChange={(e) => setSiNotes(e.target.value)}
                />
              </FormField>
              <Button type="submit" size="sm" disabled={savingDetails}>
                <Save className="h-3.5 w-3.5" />
                <span>{savingDetails ? 'Saving Logistics...' : 'Save Logistics Details'}</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Export Document PDF Studio */}
        <Card surface="dimensional" className="lg:col-span-5">
          <CardHeader>
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <FileText className="h-4 w-4 text-jd-blue" />
              Export Documentation PDF Studio
            </span>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="pdf-hs" label="HS Code (Optional)">
                <Input
                  id="pdf-hs"
                  value={hsCode}
                  onChange={(e) => setHsCode(e.target.value)}
                  placeholder="1006.30.20"
                />
              </FormField>
              <FormField id="pdf-vis" label="Invoice / PL Visibility">
                <Select
                  id="pdf-vis"
                  value={pdfVisibility}
                  onChange={(e) => setPdfVisibility(e.target.value as DocumentVisibility)}
                >
                  {DOCUMENT_VISIBILITIES.filter((v) => v !== 'public').map((v) => (
                    <option key={v} value={v}>
                      {v === 'buyer_authorized' ? 'Share with Buyer Portal' : 'Admin Only'}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <FormField id="pdf-notify" label="Notify Party (Optional Override)">
              <Input
                id="pdf-notify"
                value={notifyParty}
                onChange={(e) => setNotifyParty(e.target.value)}
                placeholder="Same as Consignee"
              />
            </FormField>
            <FormField id="pdf-marks" label="Marks &amp; Numbers">
              <Input
                id="pdf-marks"
                value={marksAndNumbers}
                onChange={(e) => setMarksAndNumbers(e.target.value)}
                placeholder={`JD ENTERPRISES / ${shipment.order.orderNumber}`}
              />
            </FormField>

            <div className="space-y-2.5 border-t border-jd-border pt-3">
              <Button
                type="button"
                size="sm"
                className="w-full justify-between"
                disabled={generatingDocType !== null}
                onClick={() => handleGeneratePdf('commercial_invoice')}
              >
                <span>
                  {generatingDocType === 'commercial_invoice'
                    ? 'Generating Commercial Invoice...'
                    : 'Generate Commercial Invoice PDF'}
                </span>
                <span className="font-mono text-[11px] opacity-85">
                  {shipment.commercialInvoiceNumber || 'Auto JDE-CI'}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full justify-between"
                disabled={generatingDocType !== null}
                onClick={() => handleGeneratePdf('packing_list')}
              >
                <span>
                  {generatingDocType === 'packing_list'
                    ? 'Generating Packing List...'
                    : 'Generate Packing List PDF'}
                </span>
                <span className="font-mono text-[11px] text-jd-blue">
                  {shipment.packingListNumber || 'Auto JDE-PL'}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full justify-between"
                disabled={generatingDocType !== null}
                onClick={() => handleGeneratePdf('shipping_instructions')}
              >
                <span>
                  {generatingDocType === 'shipping_instructions'
                    ? 'Generating Shipping Instructions...'
                    : 'Generate Shipping Instructions (SI) PDF'}
                </span>
                <span className="font-mono text-[11px] text-jd-muted">Carrier SI</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Export Documentation Checklist */}
      <Card surface="dimensional">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-extrabold text-jd-deep">
            <CheckCircle2 className="h-4 w-4 text-jd-blue" />
            Export Documentation Checklist ({shipment.checklist.length})
          </span>
          <Link href="/documents/checklist" className="text-xs font-bold text-jd-blue hover:underline">
            Edit Global Template &rarr;
          </Link>
        </CardHeader>
        <CardContent className="space-y-3">
          {shipment.checklist.map((item) => {
            const linkedDoc = item.documentId
              ? shipment.documents.find((d) => d.id === item.documentId)
              : null;
            return (
              <div
                key={item.code}
                className="flex flex-col gap-3 rounded-2xl border border-jd-border bg-jd-ice/25 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-jd-deep">{item.label}</span>
                    {item.required ? <Badge tone="gold">Mandatory</Badge> : null}
                    <Badge tone={CHECKLIST_STATUS_TONES[item.status]}>
                      {formatChecklistStatus(item.status)}
                    </Badge>
                  </div>
                  {linkedDoc ? (
                    <p className="text-xs text-jd-muted">
                      Attached:{' '}
                      <strong className="text-jd-deep">{linkedDoc.originalFilename}</strong> (
                      {formatBytes(linkedDoc.sizeBytes)}) &bull;{' '}
                      {linkedDoc.visibility === 'buyer_authorized' ? 'Shared w/ Buyer' : 'Admin Only'}
                    </p>
                  ) : (
                    <p className="text-xs text-jd-muted">No file linked yet.</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    aria-label={`Checklist status for ${item.label}`}
                    value={item.status}
                    onChange={(e) =>
                      handleChecklistStatusChange(
                        item.code,
                        e.target.value as DocumentChecklistStatus,
                      )
                    }
                    className="w-40"
                  >
                    {DOCUMENT_CHECKLIST_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {formatChecklistStatus(st)}
                      </option>
                    ))}
                  </Select>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-jd-border bg-white px-3 py-2 text-xs font-semibold text-jd-deep hover:border-jd-sky hover:bg-jd-ice">
                    <Upload className="h-3.5 w-3.5 text-jd-blue" />
                    <span>{uploadingCode === item.code ? 'Uploading...' : 'Attach File'}</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) =>
                        handleUploadChecklistDoc(item.code, item.category, item.label, e)
                      }
                    />
                  </label>

                  {linkedDoc ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        downloadAdminBinary(
                          `/admin/documents/${linkedDoc.id}/download`,
                          linkedDoc.originalFilename,
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Milestones & Internal Notes */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card surface="dimensional" className="lg:col-span-7">
          <CardHeader>
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <Anchor className="h-4 w-4 text-jd-blue" />
              Shipping Milestones &amp; Timeline
            </span>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddMilestone} className="grid gap-3 rounded-2xl border border-jd-border bg-jd-ice/35 p-4 sm:grid-cols-2">
              <FormField id="ms-code" label="Milestone Code">
                <Input
                  id="ms-code"
                  value={msCode}
                  onChange={(e) => setMsCode(e.target.value)}
                  placeholder="VESSEL_SAILED"
                />
              </FormField>
              <FormField id="ms-loc" label="Location / Port">
                <Input
                  id="ms-loc"
                  value={msLocation}
                  onChange={(e) => setMsLocation(e.target.value)}
                  placeholder="Mundra Port / Jebel Ali"
                />
              </FormField>
              <FormField id="ms-title" label="Milestone Event Title" className="sm:col-span-2" required>
                <Input
                  id="ms-title"
                  value={msTitle}
                  onChange={(e) => setMsTitle(e.target.value)}
                  placeholder="e.g., Export Customs LEO Cleared & Vessel Loaded"
                  required
                />
              </FormField>
              <FormField id="ms-notes" label="Notes" className="sm:col-span-2">
                <Input
                  id="ms-notes"
                  value={msNotes}
                  onChange={(e) => setMsNotes(e.target.value)}
                  placeholder="Optional reference details..."
                />
              </FormField>
              <div className="sm:col-span-2">
                <Button type="submit" size="sm" disabled={addingMilestone}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>{addingMilestone ? 'Recording Milestone...' : 'Log Milestone'}</span>
                </Button>
              </div>
            </form>

            <div className="space-y-2.5">
              {[...shipment.milestones].reverse().map((m, i) => (
                <div
                  key={`${m.code}-${i}`}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-jd-border bg-white p-3.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-jd-deep">{m.title}</p>
                    {m.location ? (
                      <p className="mt-0.5 flex items-center gap-1 text-jd-blue">
                        <MapPin className="h-3 w-3" /> {m.location}
                      </p>
                    ) : null}
                    {m.notes ? <p className="mt-1 text-jd-muted">{m.notes}</p> : null}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-jd-muted">
                    {formatDateTime(m.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card surface="dimensional" className="lg:col-span-5">
          <CardHeader>
            <span className="flex items-center gap-2 font-extrabold text-jd-deep">
              <Lock className="h-4 w-4 text-jd-blue" />
              Internal Logistics Notes &amp; Documents
            </span>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddNote} className="space-y-2">
              <Textarea
                rows={2}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Add internal CHA / freight forwarder coordination note (hidden from Buyer Portal)..."
              />
              <Button type="submit" size="sm" variant="outline" disabled={savingNote}>
                Add Internal Note
              </Button>
            </form>

            <div className="space-y-2 text-xs">
              {shipment.internalNotes.map((n, idx) => (
                <div key={idx} className="rounded-xl border border-jd-border bg-jd-ice/25 p-3">
                  <p className="font-bold text-jd-deep">{n.authorName}</p>
                  <p className="mt-0.5 text-jd-ink">{n.note}</p>
                  <p className="mt-1 text-[10px] text-jd-muted">{formatDateTime(n.createdAt)}</p>
                </div>
              ))}
            </div>

            <div className="border-t border-jd-border pt-3">
              <p className="mb-2 text-xs font-extrabold text-jd-deep">
                All Attached Files ({shipment.documents.length})
              </p>
              <div className="space-y-2">
                {shipment.documents.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-jd-border bg-white p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-jd-deep">{d.title}</p>
                      <p className="truncate text-[11px] text-jd-muted">
                        {d.visibility === 'buyer_authorized' ? 'Buyer Authorized' : 'Private'} &bull;{' '}
                        {formatBytes(d.sizeBytes)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        downloadAdminBinary(
                          `/admin/documents/${d.id}/download`,
                          d.originalFilename,
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

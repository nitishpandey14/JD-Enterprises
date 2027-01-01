'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Ship } from 'lucide-react';
import { ApiClientError, createApiClient } from '@jd/api-client';
import { INCOTERMS, type IncotermCode, type OrderDto, type ShipmentDto } from '@jd/shared';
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

function ScheduleShipmentFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedOrderId = searchParams.get('orderId') || '';
  const { pushToast } = useToast();

  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [orderId, setOrderId] = useState(preselectedOrderId);
  const [portOfLoading, setPortOfLoading] = useState('');
  const [destinationPort, setDestinationPort] = useState('');
  const [destinationCountry, setDestinationCountry] = useState('');
  const [incoterm, setIncoterm] = useState<IncotermCode>('CIF');
  const [shippingLine, setShippingLine] = useState('');
  const [vesselName, setVesselName] = useState('');
  const [voyageNumber, setVoyageNumber] = useState('');
  const [bookingReference, setBookingReference] = useState('');
  const [containerType, setContainerType] = useState('20ft FCL');
  const [containerNumbersText, setContainerNumbersText] = useState('');
  const [sealNumbersText, setSealNumbersText] = useState('');
  const [trackingReference, setTrackingReference] = useState('');
  const [estimatedDeparture, setEstimatedDeparture] = useState('');
  const [estimatedArrival, setEstimatedArrival] = useState('');
  const [shippingInstructionsNotes, setShippingInstructionsNotes] = useState('');

  useEffect(() => {
    const api = createApiClient();
    api
      .requestPaginated<OrderDto[]>('/admin/orders?limit=100', { cache: 'no-store' })
      .then((res) => {
        const activeOrders = res.data.filter((o) => o.orderStatus !== 'cancelled');
        setOrders(activeOrders);
        if (preselectedOrderId) {
          const matched = activeOrders.find((o) => o.id === preselectedOrderId);
          if (matched) {
            setOrderId(matched.id);
            setPortOfLoading(matched.portOfLoading);
            setDestinationPort(matched.destinationPort);
            setDestinationCountry(matched.destinationCountry || matched.buyer.country);
            setIncoterm(matched.incoterm);
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoadingOrders(false));
  }, [preselectedOrderId]);

  function handleSelectOrder(nextId: string) {
    setOrderId(nextId);
    const matched = orders.find((o) => o.id === nextId);
    if (matched) {
      setPortOfLoading(matched.portOfLoading);
      setDestinationPort(matched.destinationPort);
      setDestinationCountry(matched.destinationCountry || matched.buyer.country);
      setIncoterm(matched.incoterm);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!orderId) {
      pushToast({ title: 'Select an Export Order first', tone: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const splitTokens = (raw: string) =>
        raw
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);

      const api = createApiClient();
      const created = await api.request<ShipmentDto>('/admin/shipments', {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          portOfLoading: portOfLoading.trim() || undefined,
          destinationPort: destinationPort.trim() || undefined,
          destinationCountry: destinationCountry.trim() || undefined,
          incoterm,
          shippingLine: shippingLine.trim() || undefined,
          vesselName: vesselName.trim() || undefined,
          voyageNumber: voyageNumber.trim() || undefined,
          bookingReference: bookingReference.trim() || undefined,
          containerType: containerType.trim() || undefined,
          containerNumbers: splitTokens(containerNumbersText),
          sealNumbers: splitTokens(sealNumbersText),
          trackingReference: trackingReference.trim() || undefined,
          estimatedDeparture: estimatedDeparture
            ? new Date(estimatedDeparture).toISOString()
            : null,
          estimatedArrival: estimatedArrival ? new Date(estimatedArrival).toISOString() : null,
          shippingInstructionsNotes: shippingInstructionsNotes.trim() || undefined,
        }),
      });
      pushToast({
        title: `Shipment ${created.shipmentNumber} Scheduled`,
        message: 'Export documentation checklist initialized cleanly.',
        tone: 'success',
      });
      router.push(`/shipments/${created.id}`);
    } catch (err) {
      pushToast({
        title: 'Unable to schedule shipment',
        message: err instanceof ApiClientError ? err.message : 'Validation failed',
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingOrders) {
    return <LoadingState label="Loading eligible export orders..." />;
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-jd-border pb-5">
        <Link
          href="/shipments"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-jd-blue hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Shipments</span>
        </Link>
        <div className="flex items-center gap-2.5">
          <Ship className="h-6 w-6 text-jd-blue" />
          <h1 className="text-2xl font-extrabold text-jd-deep">Schedule New Export Shipment</h1>
        </div>
        <p className="mt-1 text-sm text-jd-muted">
          Bind an active Export Order to container equipment, vessel routing, and the automated
          JD Enterprises Export Documentation Checklist.
        </p>
      </div>

      <Card surface="dimensional">
        <CardHeader>
          <h2 className="font-extrabold text-jd-deep">Shipment Allocation &amp; Routing</h2>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <FormField id="ship-order" label="Linked Export Order" required>
              <Select
                id="ship-order"
                value={orderId}
                onChange={(e) => handleSelectOrder(e.target.value)}
                required
              >
                <option value="">Select an Export Order...</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} — {o.buyer.companyName} ({o.portOfLoading} &rarr;{' '}
                    {o.destinationPort})
                  </option>
                ))}
              </Select>
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField id="ship-pol" label="Port of Loading (POL)" required>
                <Input
                  id="ship-pol"
                  value={portOfLoading}
                  onChange={(e) => setPortOfLoading(e.target.value)}
                  placeholder="e.g., Nhava Sheva (INNSA)"
                  required
                />
              </FormField>
              <FormField id="ship-pod" label="Destination Port (POD)" required>
                <Input
                  id="ship-pod"
                  value={destinationPort}
                  onChange={(e) => setDestinationPort(e.target.value)}
                  placeholder="e.g., Jebel Ali (AEJEA)"
                  required
                />
              </FormField>
              <FormField id="ship-country" label="Destination Country">
                <Input
                  id="ship-country"
                  value={destinationCountry}
                  onChange={(e) => setDestinationCountry(e.target.value)}
                  placeholder="UAE"
                />
              </FormField>
              <FormField id="ship-incoterm" label="Incoterm">
                <Select
                  id="ship-incoterm"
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
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField id="ship-line" label="Shipping Line / Carrier">
                <Input
                  id="ship-line"
                  value={shippingLine}
                  onChange={(e) => setShippingLine(e.target.value)}
                  placeholder="MSC / Maersk / CMA CGM"
                />
              </FormField>
              <FormField id="ship-vessel" label="Vessel Name">
                <Input
                  id="ship-vessel"
                  value={vesselName}
                  onChange={(e) => setVesselName(e.target.value)}
                  placeholder="MV Ocean Horizon"
                />
              </FormField>
              <FormField id="ship-voyage" label="Voyage Number">
                <Input
                  id="ship-voyage"
                  value={voyageNumber}
                  onChange={(e) => setVoyageNumber(e.target.value)}
                  placeholder="V.204W"
                />
              </FormField>
              <FormField id="ship-booking" label="Booking Reference">
                <Input
                  id="ship-booking"
                  value={bookingReference}
                  onChange={(e) => setBookingReference(e.target.value)}
                  placeholder="BKG-77890"
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField id="ship-ctype" label="Container Specification">
                <Input
                  id="ship-ctype"
                  value={containerType}
                  onChange={(e) => setContainerType(e.target.value)}
                  placeholder="1 x 20ft FCL"
                />
              </FormField>
              <FormField id="ship-cnums" label="Container Number(s)">
                <Input
                  id="ship-cnums"
                  value={containerNumbersText}
                  onChange={(e) => setContainerNumbersText(e.target.value)}
                  placeholder="MSCU1234567, MSCU7654321"
                />
              </FormField>
              <FormField id="ship-seals" label="Customs / Liner Seal(s)">
                <Input
                  id="ship-seals"
                  value={sealNumbersText}
                  onChange={(e) => setSealNumbersText(e.target.value)}
                  placeholder="SL990112"
                />
              </FormField>
              <FormField id="ship-track" label="Carrier Tracking Reference">
                <Input
                  id="ship-track"
                  value={trackingReference}
                  onChange={(e) => setTrackingReference(e.target.value)}
                  placeholder="Carrier B/L or Booking Track Ref"
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="ship-etd" label="Estimated Departure (ETD)">
                <Input
                  id="ship-etd"
                  type="date"
                  value={estimatedDeparture}
                  onChange={(e) => setEstimatedDeparture(e.target.value)}
                />
              </FormField>
              <FormField id="ship-eta" label="Estimated Arrival (ETA)">
                <Input
                  id="ship-eta"
                  type="date"
                  value={estimatedArrival}
                  onChange={(e) => setEstimatedArrival(e.target.value)}
                />
              </FormField>
            </div>

            <FormField id="ship-si" label="Shipping Instructions & B/L Remarks">
              <Textarea
                id="ship-si"
                rows={3}
                value={shippingInstructionsNotes}
                onChange={(e) => setShippingInstructionsNotes(e.target.value)}
                placeholder="Clean on-board B/L, Phytosanitary + Certificate of Origin requirements..."
              />
            </FormField>

            <div className="flex justify-end gap-3 border-t border-jd-border pt-4">
              <Link href="/shipments">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Scheduling Shipment...' : 'Create Shipment & Initialize Checklist'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminScheduleShipmentPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading shipment scheduler..." />}>
      <ScheduleShipmentFormInner />
    </Suspense>
  );
}

import {
  isValidShipmentStatusTransition,
  SHIPMENT_STATUS_LABELS,
  type OrderLineItemDto,
  type ShipmentStatus,
} from '@jd/shared';

export { isValidShipmentStatusTransition, SHIPMENT_STATUS_LABELS };

export function nextRecommendedOrderStatusForShipment(
  currentOrderStatus: string,
  shipmentStatus: ShipmentStatus,
): 'shipment_in_progress' | 'delivered' | null {
  if (
    ['departed', 'in_transit', 'arrived', 'customs_cleared'].includes(shipmentStatus) &&
    currentOrderStatus === 'ready_for_shipment'
  ) {
    return 'shipment_in_progress';
  }
  if (shipmentStatus === 'delivered' && currentOrderStatus === 'shipment_in_progress') {
    return 'delivered';
  }
  return null;
}

export interface EstimatedWeightsResult {
  netWeightKg: number;
  grossWeightKg: number;
  estimatedPackagesCount: number;
}

/**
 * Estimates net weight (kg), tare-adjusted gross weight (kg), and package counts
 * deterministically from order line item quantities and units when not explicitly supplied.
 */
export function computeExportPackingSummary(
  items: ReadonlyArray<Pick<OrderLineItemDto, 'quantity' | 'unit' | 'packaging'>>,
  overrides?: {
    packagesCount?: number | null;
    netWeightKg?: number | null;
    grossWeightKg?: number | null;
  },
): EstimatedWeightsResult {
  let derivedNetKg = 0;
  let derivedPackages = 0;

  for (const item of items) {
    const unitLower = item.unit.toLowerCase();
    let kg = item.quantity;
    if (unitLower.includes('mt') || unitLower.includes('metric ton') || unitLower === 'ton' || unitLower === 'tons') {
      kg = item.quantity * 1000;
    } else if (unitLower.includes('quintal')) {
      kg = item.quantity * 100;
    }
    derivedNetKg += kg;

    const bagMatch = item.packaging.match(/(\d+(?:\.\d+)?)\s*kg/i);
    if (bagMatch && bagMatch[1]) {
      const bagWeight = Number.parseFloat(bagMatch[1]);
      if (bagWeight > 0) {
        derivedPackages += Math.ceil(kg / bagWeight);
      }
    } else {
      derivedPackages += Math.max(1, Math.round(item.quantity));
    }
  }

  const netWeightKg =
    overrides?.netWeightKg && overrides.netWeightKg > 0
      ? Number(overrides.netWeightKg.toFixed(2))
      : Number(derivedNetKg.toFixed(2));
  const grossWeightKg =
    overrides?.grossWeightKg && overrides.grossWeightKg > 0
      ? Number(overrides.grossWeightKg.toFixed(2))
      : Number((netWeightKg * 1.015).toFixed(2));
  const estimatedPackagesCount =
    overrides?.packagesCount && overrides.packagesCount > 0
      ? overrides.packagesCount
      : Math.max(1, derivedPackages);

  return {
    netWeightKg,
    grossWeightKg,
    estimatedPackagesCount,
  };
}

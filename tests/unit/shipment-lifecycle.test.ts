import { describe, expect, it } from 'vitest';
import {
  computeExportPackingSummary,
  isValidShipmentStatusTransition,
  nextRecommendedOrderStatusForShipment,
} from '../../apps/backend/src/utils/shipment-lifecycle.js';

describe('Phase 10 Shipment Lifecycle & Export Packing Unit Checks', () => {
  it('validates progressive shipment transitions and blocks skipped stages', () => {
    expect(isValidShipmentStatusTransition('scheduled', 'stuffing')).toBe(true);
    expect(isValidShipmentStatusTransition('scheduled', 'gate_in')).toBe(true);
    expect(isValidShipmentStatusTransition('scheduled', 'departed')).toBe(true);
    expect(isValidShipmentStatusTransition('stuffing', 'gate_in')).toBe(true);
    expect(isValidShipmentStatusTransition('departed', 'in_transit')).toBe(true);
    expect(isValidShipmentStatusTransition('in_transit', 'arrived')).toBe(true);
    expect(isValidShipmentStatusTransition('arrived', 'customs_cleared')).toBe(true);
    expect(isValidShipmentStatusTransition('customs_cleared', 'delivered')).toBe(true);

    // Invalid skips or reverse from terminal states
    expect(isValidShipmentStatusTransition('scheduled', 'delivered')).toBe(false);
    expect(isValidShipmentStatusTransition('scheduled', 'arrived')).toBe(false);
    expect(isValidShipmentStatusTransition('delivered', 'in_transit')).toBe(false);
    expect(isValidShipmentStatusTransition('cancelled', 'scheduled')).toBe(false);
  });

  it('computes net, tare-adjusted gross weight, and bag counts from MT/kg items', () => {
    const res = computeExportPackingSummary([
      { quantity: 25, unit: 'MT', packaging: '25 kg PP Woven Bags' },
      { quantity: 500, unit: 'kg', packaging: '50 kg Jute Bags' },
    ]);

    expect(res.netWeightKg).toBe(25500);
    expect(res.grossWeightKg).toBeCloseTo(25882.5, 2);
    expect(res.estimatedPackagesCount).toBe(1010);

    const overridden = computeExportPackingSummary(
      [{ quantity: 25, unit: 'MT', packaging: '25 kg Bags' }],
      { packagesCount: 999, netWeightKg: 24975, grossWeightKg: 25300 },
    );
    expect(overridden).toEqual({
      netWeightKg: 24975,
      grossWeightKg: 25300,
      estimatedPackagesCount: 999,
    });
  });

  it('recommends synchronized order statuses safely on maritime milestones', () => {
    expect(nextRecommendedOrderStatusForShipment('ready_for_shipment', 'departed')).toBe(
      'shipment_in_progress',
    );
    expect(nextRecommendedOrderStatusForShipment('shipment_in_progress', 'delivered')).toBe(
      'delivered',
    );
    expect(nextRecommendedOrderStatusForShipment('confirmed', 'departed')).toBeNull();
  });
});

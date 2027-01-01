import { describe, expect, it } from 'vitest';
import {
  isValidOrderStatusTransition,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_TRANSITION_MAP,
} from '@jd/shared';
import { orderCreateManualSchema, orderPaymentRecordSchema } from '@jd/validators';

describe('Phase 8 Unit Tests: Order Lifecycle & Validation', () => {
  it('defines labels and transition rules for all 13 order lifecycle statuses', () => {
    expect(ORDER_STATUSES.length).toBe(13);
    for (const status of ORDER_STATUSES) {
      expect(ORDER_STATUS_LABELS[status]).toBeTruthy();
      expect(Array.isArray(ORDER_TRANSITION_MAP[status])).toBe(true);
    }
  });

  it('permits valid export execution paths and rejects invalid jumps or terminal reversals', () => {
    expect(isValidOrderStatusTransition('draft', 'confirmed')).toBe(true);
    expect(isValidOrderStatusTransition('confirmed', 'advance_payment_pending')).toBe(true);
    expect(isValidOrderStatusTransition('advance_payment_pending', 'payment_partially_received')).toBe(
      true,
    );
    expect(isValidOrderStatusTransition('payment_partially_received', 'procurement_in_progress')).toBe(
      true,
    );
    expect(isValidOrderStatusTransition('procurement_in_progress', 'quality_inspection')).toBe(true);
    expect(isValidOrderStatusTransition('quality_inspection', 'ready_for_shipment')).toBe(true);
    expect(isValidOrderStatusTransition('ready_for_shipment', 'shipment_in_progress')).toBe(true);
    expect(isValidOrderStatusTransition('shipment_in_progress', 'delivered')).toBe(true);
    expect(isValidOrderStatusTransition('delivered', 'completed')).toBe(true);
    expect(isValidOrderStatusTransition('procurement_in_progress', 'on_hold')).toBe(true);
    expect(isValidOrderStatusTransition('on_hold', 'procurement_in_progress')).toBe(true);

    // Disallowed invalid jumps & terminal locks
    expect(isValidOrderStatusTransition('draft', 'delivered')).toBe(false);
    expect(isValidOrderStatusTransition('confirmed', 'completed')).toBe(false);
    expect(isValidOrderStatusTransition('completed', 'delivered')).toBe(false);
    expect(isValidOrderStatusTransition('completed', 'cancelled')).toBe(false);
    expect(isValidOrderStatusTransition('cancelled', 'confirmed')).toBe(false);
  });

  it('validates payment verification constraints and manual order line item payloads', () => {
    const unverifiedZeroPaid = orderPaymentRecordSchema.safeParse({
      type: 'invoice',
      amount: 10000,
      paidAmount: 0,
      verified: false,
    });
    expect(unverifiedZeroPaid.success).toBe(true);

    const invalidVerifiedZero = orderPaymentRecordSchema.safeParse({
      type: 'advance',
      amount: 10000,
      paidAmount: 0,
      verified: true,
    });
    expect(invalidVerifiedZero.success).toBe(false);

    const invalidOverpay = orderPaymentRecordSchema.safeParse({
      type: 'advance',
      amount: 5000,
      paidAmount: 6000,
      verified: true,
    });
    expect(invalidOverpay.success).toBe(false);

    const invalidOrderEmptyItems = orderCreateManualSchema.safeParse({
      buyerId: '64f1c2e9a1b2c3d4e5f60001',
      items: [],
      destinationPort: 'Jebel Ali',
      destinationCountry: 'UAE',
      paymentTerms: '30% Advance',
    });
    expect(invalidOrderEmptyItems.success).toBe(false);
  });
});

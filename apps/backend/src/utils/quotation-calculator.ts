import type {
  CurrencyCode,
  QuotationChargeLineDto,
  QuotationLineItemDto,
  QuotationRevisionComparisonDto,
  QuotationRevisionSnapshotDto,
} from '@jd/shared';
import type { QuotationLineItemInput } from '@jd/validators';

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrencyAmount(amount: number, currency: CurrencyCode): string {
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface CalculatedQuotationTotals {
  items: Array<
    QuotationLineItemInput & {
      productId: string | null;
      lineTotal: number;
    }
  >;
  subtotal: number;
  packagingCharges: number;
  freightCharges: number;
  insuranceCharges: number;
  otherCharges: QuotationChargeLineDto[];
  chargesTotal: number;
  totalAmount: number;
}

export function calculateQuotationTotals(input: {
  items: QuotationLineItemInput[];
  packagingCharges?: number;
  freightCharges?: number;
  insuranceCharges?: number;
  otherCharges?: Array<{ label: string; amount: number }>;
}): CalculatedQuotationTotals {
  const computedItems = input.items.map((item) => {
    const qty = Number(item.quantity);
    const price = roundCurrency(Number(item.unitPrice));
    const lineTotal = roundCurrency(qty * price);
    return {
      productId: item.productId ?? null,
      productName: item.productName.trim(),
      grade: item.grade.trim(),
      specifications: item.specifications?.trim() || undefined,
      packaging: item.packaging.trim(),
      quantity: qty,
      unit: item.unit.trim(),
      unitPrice: price,
      lineTotal,
    };
  });

  const subtotal = roundCurrency(
    computedItems.reduce((acc, row) => acc + row.lineTotal, 0),
  );
  const packagingCharges = roundCurrency(Number(input.packagingCharges ?? 0));
  const freightCharges = roundCurrency(Number(input.freightCharges ?? 0));
  const insuranceCharges = roundCurrency(Number(input.insuranceCharges ?? 0));
  const otherCharges = (input.otherCharges ?? []).map((ch) => ({
    label: ch.label.trim(),
    amount: roundCurrency(Number(ch.amount)),
  }));

  const otherChargesSum = otherCharges.reduce((acc, ch) => acc + ch.amount, 0);
  const chargesTotal = roundCurrency(
    packagingCharges + freightCharges + insuranceCharges + otherChargesSum,
  );
  const totalAmount = roundCurrency(subtotal + chargesTotal);

  return {
    items: computedItems,
    subtotal,
    packagingCharges,
    freightCharges,
    insuranceCharges,
    otherCharges,
    chargesTotal,
    totalAmount,
  };
}

function summarizeItem(item: QuotationLineItemDto, currency: CurrencyCode): string {
  return `${item.quantity} ${item.unit} (${item.packaging}) @ ${formatCurrencyAmount(item.unitPrice, currency)} = ${formatCurrencyAmount(item.lineTotal, currency)}`;
}

export function compareQuotationRevisions(
  previous: QuotationRevisionSnapshotDto,
  next: QuotationRevisionSnapshotDto,
): QuotationRevisionComparisonDto {
  const changes: QuotationRevisionComparisonDto['changes'] = [];

  const scalarChecks: Array<{
    field: string;
    label: string;
    before: string;
    after: string;
  }> = [
    {
      field: 'currency',
      label: 'Currency',
      before: previous.currency,
      after: next.currency,
    },
    {
      field: 'incoterm',
      label: 'Incoterms',
      before: previous.incoterm,
      after: next.incoterm,
    },
    {
      field: 'portOfLoading',
      label: 'Port of Loading',
      before: previous.portOfLoading,
      after: next.portOfLoading,
    },
    {
      field: 'destinationPort',
      label: 'Destination Port',
      before: previous.destinationPort,
      after: next.destinationPort,
    },
    {
      field: 'paymentTerms',
      label: 'Payment Terms',
      before: previous.paymentTerms,
      after: next.paymentTerms,
    },
    {
      field: 'validUntil',
      label: 'Valid Until',
      before: previous.validUntil.slice(0, 10),
      after: next.validUntil.slice(0, 10),
    },
    {
      field: 'subtotal',
      label: 'Commodity Subtotal',
      before: formatCurrencyAmount(previous.subtotal, previous.currency),
      after: formatCurrencyAmount(next.subtotal, next.currency),
    },
    {
      field: 'packagingCharges',
      label: 'Packaging Charges',
      before: formatCurrencyAmount(previous.packagingCharges, previous.currency),
      after: formatCurrencyAmount(next.packagingCharges, next.currency),
    },
    {
      field: 'freightCharges',
      label: 'Freight Charges',
      before: formatCurrencyAmount(previous.freightCharges, previous.currency),
      after: formatCurrencyAmount(next.freightCharges, next.currency),
    },
    {
      field: 'insuranceCharges',
      label: 'Insurance Charges',
      before: formatCurrencyAmount(previous.insuranceCharges, previous.currency),
      after: formatCurrencyAmount(next.insuranceCharges, next.currency),
    },
    {
      field: 'totalAmount',
      label: 'Total Quote Value',
      before: formatCurrencyAmount(previous.totalAmount, previous.currency),
      after: formatCurrencyAmount(next.totalAmount, next.currency),
    },
  ];

  for (const check of scalarChecks) {
    if (check.before !== check.after) {
      changes.push(check);
    }
  }

  const prevMap = new Map<string, QuotationLineItemDto>();
  for (const item of previous.items) {
    prevMap.set(`${item.productName.toLowerCase()}::${item.grade.toLowerCase()}`, item);
  }
  const nextMap = new Map<string, QuotationLineItemDto>();
  for (const item of next.items) {
    nextMap.set(`${item.productName.toLowerCase()}::${item.grade.toLowerCase()}`, item);
  }

  const itemChanges: QuotationRevisionComparisonDto['itemChanges'] = [];
  for (const [key, nextItem] of nextMap.entries()) {
    const prevItem = prevMap.get(key);
    if (!prevItem) {
      itemChanges.push({
        productName: nextItem.productName,
        grade: nextItem.grade,
        changeType: 'added',
        afterSummary: summarizeItem(nextItem, next.currency),
      });
    } else {
      const prevSum = summarizeItem(prevItem, previous.currency);
      const nextSum = summarizeItem(nextItem, next.currency);
      itemChanges.push({
        productName: nextItem.productName,
        grade: nextItem.grade,
        changeType: prevSum === nextSum ? 'unchanged' : 'modified',
        beforeSummary: prevSum,
        afterSummary: nextSum,
      });
    }
  }

  for (const [key, prevItem] of prevMap.entries()) {
    if (!nextMap.has(key)) {
      itemChanges.push({
        productName: prevItem.productName,
        grade: prevItem.grade,
        changeType: 'removed',
        beforeSummary: summarizeItem(prevItem, previous.currency),
      });
    }
  }

  return {
    fromRevisionNumber: previous.revisionNumber,
    toRevisionNumber: next.revisionNumber,
    changes,
    itemChanges,
  };
}

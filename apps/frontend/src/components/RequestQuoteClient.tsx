'use client';

import { useSearchParams } from 'next/navigation';
import { EnquiryForm } from '@/components/EnquiryForm';

export function RequestQuoteClient() {
  const params = useSearchParams();
  const productParam = params.get('product');

  const defaultProductInterest =
    productParam === 'soybean'
      ? 'Non-GMO Yellow Soybean (Food Grade)'
      : productParam === 'rice'
        ? '1121 Steam Basmati Rice'
        : '1121 Steam Basmati Rice';

  return (
    <EnquiryForm
      mode="rfq"
      defaultProductInterest={defaultProductInterest}
      heading="International Buyer Request for Quotation (RFQ)"
      subheading="All fields marked with * are required so our export team can prepare an accurate FOB, CIF, or CFR commercial offer."
    />
  );
}

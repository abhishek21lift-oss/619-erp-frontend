'use client';

/**
 * The studio's view of a UPI payment — an order the trainer opened at the
 * desk. Members pay at /member/pay/[orderId]; the portal guard keeps each
 * account in its own app, so this route is the trainer's only.
 */

import { Wallet } from 'lucide-react';
import Guard from '@/components/Guard';
import { PageHero } from '@/components/ui';
import UpiPayScreen from '@/components/payments/UpiPayScreen';

export default function PayPage() {
  return (
    <Guard>
      <div className="mx-auto w-full max-w-[560px]">
        <PageHero compact title="Payment" icon={<Wallet size={18} />} />
        <UpiPayScreen backHref="/finance/verify-payments" backLabel="Back to payments" />
      </div>
    </Guard>
  );
}

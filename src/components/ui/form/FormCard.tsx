'use client';

import * as React from 'react';
import { cn } from '../cn';

/**
 * The single Quiet Studio form surface. Mirrors the card on
 * /pt-os/new-client: rounded card, hairline border, card shadow. Pages wrap
 * it in their own centered width (`mx-auto w-full max-w-[832px]`).
 */
export function FormCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn('relative rounded-[21px] border px-3.5 py-5 sm:rounded-[26px] sm:px-8 sm:py-7', className)}
      style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}
    >
      {children}
    </div>
  );
}

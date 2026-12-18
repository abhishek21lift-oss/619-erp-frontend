import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from '@/lib/og-card';

export const alt = 'MY PT STUDIO pricing for gym and personal trainer software in India';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function OpengraphImage() {
  return renderOgCard({
    eyebrow: 'Pricing · INR',
    title: 'Pricing for gym & PT studio software in India.',
  });
}

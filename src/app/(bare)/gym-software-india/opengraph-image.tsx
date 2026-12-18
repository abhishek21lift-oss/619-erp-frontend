import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from '@/lib/og-card';

export const alt = 'Gym and fitness studio software in India — MY PT STUDIO';
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function OpengraphImage() {
  return renderOgCard({
    eyebrow: 'Gym & fitness studio software · India',
    title: 'Built around personal training.',
  });
}

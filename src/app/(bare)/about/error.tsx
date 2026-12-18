'use client';

import RouteError from '@/components/RouteError';

export default function AboutError(
  props: { error: Error & { digest?: string }; reset: () => void },
) {
  return <RouteError {...props} shell={false} segment="about" />;
}

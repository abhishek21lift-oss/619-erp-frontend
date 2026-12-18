'use client';

import RouteError from '@/components/RouteError';

export default function PrivacyError(
  props: { error: Error & { digest?: string }; reset: () => void },
) {
  return <RouteError {...props} shell={false} segment="privacy" />;
}

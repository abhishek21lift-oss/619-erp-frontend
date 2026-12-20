import MotionProvider from '@/components/MotionProvider';

// Billing is an authenticated surface with its own entrance motion; it keeps
// framer-motion here rather than in the root layout every public page loads.
export default function SubscriptionLayout({ children }: { children: React.ReactNode }) {
  return <MotionProvider>{children}</MotionProvider>;
}

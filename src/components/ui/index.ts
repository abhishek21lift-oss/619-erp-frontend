// frontend/src/components/ui/index.ts
//
// Public surface of the design system. Add anything new here so call sites
// import from `@/components/ui` rather than reaching into individual files.

export { cn } from './cn';

export { Button, type ButtonProps } from './Button';

export { Card, CardHeader, CardTitle, CardDescription, CardBody, cardSurfaceGlow } from './Card';

export { Badge } from './Badge';

export { Skeleton } from './Skeleton';

export { EmptyState } from './EmptyState';

export { Disclosure } from './Disclosure';

export { KpiCard } from './KpiCard';

export { DonutChart } from './DonutChart';

export { PageHeader } from './PageHeader';

// The form system. FormField is the layout + accessibility primitive that
// wraps any control; the natives and SearchField consume its wiring. FloatInput
// below is the floating-label alternative, kept for the auth and onboarding
// forms — FORM-SYSTEM.md says which to use where.
export { FormField, TextInput, TextArea, SelectInput, SearchField } from './form';

export { FloatInput } from './FloatInput';
export { Slider } from './Slider';

export { FilterChips } from './FilterChips';

export { default as PullToRefresh } from './PullToRefresh';

export { Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription } from './dialog';

export { PageHero, PageContainer, PageActions, HeroChip } from './PageHero';
export type { PageAccent } from './pageAccents';

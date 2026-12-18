import type { FaqItem } from './faq-content';

/**
 * PT OS FAQ — the single source for both the accordion on `/pt-os` and the
 * FAQPage JSON-LD that page renders. Same rule as the homepage list: the
 * markup may only claim answers that are actually on the page.
 */
export const PT_OS_FAQ: FaqItem[] = [
  {
    q: 'Who is PT OS for?',
    a: 'Independent personal trainers, boutique PT studios, strength coaches and online coaches in India — anyone who trains clients and also runs the business.',
  },
  {
    q: 'How is this different from a diary or Excel sheet?',
    a: 'A diary cannot remind a client to renew, reconcile a UPI payment, or show attendance trends. PT OS keeps clients, sessions, payments and renewals in one searchable record.',
  },
  {
    q: 'How is this different from generic gym management software?',
    a: 'Gym software is built for front-desk operations across hundreds of members. PT OS is built around the trainer-client relationship: programmes, assessments, progress reviews and personal follow-ups.',
  },
  {
    q: 'Does it work for online coaching?',
    a: 'Yes. Programmes, diet plans, progress tracking and payments work the same whether the client trains in person or online.',
  },
  {
    q: 'What does it cost to try?',
    a: 'Every plan starts with a 7-day free trial. No card is required to start.',
  },
  {
    q: 'Does PT OS support UPI, cash and GST invoices?',
    a: 'Yes. Record UPI and cash payments in Indian rupees against the client and package, verify a UPI transfer before marking it paid, and track dues and balances. Set your GST rate in UPI settings so receipts show the tax breakdown where configured.',
  },
  {
    q: 'Can a small PT studio or PT-led gym run on PT OS?',
    a: 'Yes. PT OS is built for independent trainers, boutique PT studios and PT-led gyms whose business is personal training and small-group coaching. Plans differ by billing period and active-client limit. It is not a retail POS or supplement inventory system — keep retail billing separate.',
  },
  {
    q: 'Do clients get their own login?',
    a: 'Yes. Every client gets a separate Member Login where they see only their own membership, payments, attendance and progress — never another client’s data. The workspace stays web-based, so clients do not need to install an app.',
  },
  {
    q: 'How does AI help a trainer inside PT OS?',
    a: 'AI features draft workouts, diet plans and insights from the context in the client record. You review and edit every draft before a client sees it. AI output is a starting point for a qualified trainer, not medical advice.',
  },
  {
    q: 'How do WhatsApp reminders and QR check-in work?',
    a: 'Renewal nudges, birthday wishes and check-in reminders can be sent from the client’s record on WhatsApp. QR check-in runs on a phone at the studio door and records attendance against the same client — no desktop terminal is needed.',
  },
];

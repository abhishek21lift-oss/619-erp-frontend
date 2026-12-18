import type { FaqItem } from './faq-content';

/**
 * FAQs for the public P0 pages. Each list is the single source for both the
 * accordion and the FAQPage JSON-LD on its page, same rule as HOME_FAQ.
 * Answers only state things the live product or a provider's public page
 * actually says — no invented prices, ratings or competitor gaps.
 */

export const PRICING_FAQ: FaqItem[] = [
  {
    q: 'How much does MY PT STUDIO cost in India?',
    a: 'Plans are priced in Indian rupees (INR) and shown live on this page from the same catalogue checkout uses, including any active launch or Founder’s Club offer. Every plan starts with a 7-day free trial.',
  },
  {
    q: 'Do I need a card to start the free trial?',
    a: 'No card is required to create your studio account or start the trial. Our team reviews every new studio, and your 7-day trial starts on the day it is approved — not when you submit the form.',
  },
  {
    q: 'How does GST work?',
    a: 'For your own client payments, you set your GST percentage in UPI settings and receipts show the tax breakdown where configured. For your MY PT STUDIO subscription, GST is handled on your platform invoice as shown by the billing settings at checkout.',
  },
  {
    q: 'Which payment methods can I record for my clients?',
    a: 'You can record UPI and cash payments in rupees, verify a UPI transfer before marking it paid, and track dues, invoices and package balances against the same client record. No side spreadsheet is needed.',
  },
  {
    q: 'What is included in every plan?',
    a: 'Every plan includes the core platform for running a training business: client records, programme and nutrition builders, progress tracking, payments and invoices, and client access. The live plan cards above list the client limit and features for each plan.',
  },
  {
    q: 'What happens when the trial ends?',
    a: 'You choose the plan that fits your studio from the live catalogue on this page. The trial gives you the working platform first, so you can decide based on your own clients and workflow.',
  },
  {
    q: 'Is MY PT STUDIO useful for a solo trainer or a small studio?',
    a: 'Yes. Independent personal trainers, boutique PT studios and PT-led gyms use the same workspace. Choose a plan by the number of active clients you manage; the live cards above show each plan’s stated limit.',
  },
];

export const GYM_SOFTWARE_INDIA_FAQ: FaqItem[] = [
  {
    q: 'What is gym software in India?',
    a: 'Gym software is a cloud platform a gym or personal training studio uses to run day-to-day operations: client and member records, training plans, attendance and check-in, payments and dues, invoices, renewals and follow-ups. MY PT STUDIO is built around the personal-training side of that work.',
  },
  {
    q: 'Is MY PT STUDIO a full gym management system?',
    a: 'It is built for personal-training-led gyms, boutique PT studios and independent trainers. It covers client records, PAR-Q and assessments, programmes, nutrition, attendance and QR check-in, UPI and cash payment tracking, invoices, dues, WhatsApp reminders and renewals. It is not a retail POS or supplement inventory system — keep retail billing separate.',
  },
  {
    q: 'Does it support UPI and cash payments?',
    a: 'Yes. You can record UPI transfers and cash payments, verify a UPI transfer before marking it paid, and track dues, invoices and package balances in rupees. GST can be configured in UPI settings so receipts show the tax breakdown.',
  },
  {
    q: 'Does it work for a small studio or a solo trainer?',
    a: 'Yes. The platform is web-based and works on a phone, tablet or computer. It is designed around the trainer who also runs the business, with plans that differ by billing period and active-client limit.',
  },
  {
    q: 'Do clients need to install an app?',
    a: 'No. The platform is web-based and mobile-friendly. Every client gets their own Member Login where they see only their own membership, payments, attendance and progress.',
  },
  {
    q: 'How do WhatsApp reminders and check-ins work?',
    a: 'Renewal nudges, birthday wishes and check-in reminders can be sent from the client’s profile on WhatsApp, where Indian clients actually reply. QR check-in runs on a phone at the studio door — no desktop terminal is required.',
  },
  {
    q: 'What does it cost to start?',
    a: 'Plans are priced in INR and shown live on the pricing page. Every plan starts with a 7-day free trial after our team approves your studio, and no card is required to apply.',
  },
];

export const COMPARE_FAQ: FaqItem[] = [
  {
    q: 'How did you prepare these comparisons?',
    a: 'Each comparison uses facts published on the provider’s own public pricing and product pages on 18 December 2026. MY PT STUDIO is our own product, so we link every competitor page so you can verify the details yourself before choosing.',
  },
  {
    q: 'Which software is best for a personal trainer in India?',
    a: 'It depends on how you work: whether you need a free tier, how many active clients you have, whether you collect UPI and cash payments, whether you need GST invoices and WhatsApp follow-ups, and whether you want training, nutrition and assessments in the same client record. Shortlist two or three options and compare them against your own workflow.',
  },
  {
    q: 'Do these pages list every feature?',
    a: 'No. They highlight the facts that matter most when choosing software for an Indian PT studio. Always check each provider’s own site for its current plan limits, add-on prices and terms.',
  },
  {
    q: 'Why do the prices on competitor pages change?',
    a: 'Software providers change pricing, launch offers and plan limits from time to time. The “as of 18 December 2026” date on each page tells you when the figures were read; confirm the latest price on the provider’s site.',
  },
];

export const TRAINAQ_FAQ: FaqItem[] = [
  {
    q: 'How much does Trainaq cost in India?',
    a: 'As of 18 December 2026, Trainaq’s India pricing page lists a Free plan (2 clients, 1 coach account) and paid plans: Starter at ₹333/month or ₹3,999/year + GST (up to 10 active clients), Pro at ₹750/month or ₹8,999/year + GST (up to 50 active clients) and Studio at ₹1,667/month or ₹19,999/year + GST (up to 200 active clients). Those cards show a Founder offer (14 months for the price of 12 on yearly plans, first 100 coaches or till 31 Dec); its FAQ quotes standard monthly prices of ₹399, ₹899 and ₹1,999 with 18% GST extra. Prices and offers can change; check trainaq.com/in/pricing.',
  },
  {
    q: 'Does Trainaq offer a free trial?',
    a: 'Yes. Trainaq’s India pricing page lists a 7-day free trial on paid plans with no card needed.',
  },
  {
    q: 'How is MY PT STUDIO different from Trainaq?',
    a: 'MY PT STUDIO is built around one record per client for a PT studio: PAR-Q and assessments, programmes and nutrition, progress, UPI and cash payment verification, dues, GST-aware invoices, WhatsApp reminders and QR check-in. Trainaq also publishes a broad coaching and gym feature set, including 3D exercise videos, AI food photo logging and an AI website builder. Compare both against the workflow you run every day.',
  },
];

export const COACHFIT_FAQ: FaqItem[] = [
  {
    q: 'How much does CoachFit cost?',
    a: 'As of 18 December 2026, CoachFit lists ₹299/month or ₹2,999/year for one gym with unlimited members and unlimited staff. Extra branches are listed at ₹199/month per branch, and WhatsApp messages are billed from prepaid credit. Its pricing page also lists a 5-day free trial with no card required. Check coachfit.in/pricing for current terms.',
  },
  {
    q: 'Who is CoachFit aimed at?',
    a: 'CoachFit’s public pricing page positions it as gym management software built for India, with one flat price for a gym (unlimited members and staff), plus paid add-ons for extra branches and WhatsApp messages.',
  },
  {
    q: 'How is MY PT STUDIO different from CoachFit?',
    a: 'MY PT STUDIO is built around the trainer-client relationship: assessments and PAR-Q, workout and nutrition builders, AI drafts reviewed by the trainer, progress tracking, UPI and cash payment verification, dues and invoices, WhatsApp reminders and QR check-in live on one client record. Plans are priced in INR with live pricing on our pricing page and start with a 7-day free trial after approval. CoachFit’s flat per-gym pricing and add-ons may suit a front-desk-led gym; check both against how your studio works.',
  },
];

export const TRAINERIZE_FAQ: FaqItem[] = [
  {
    q: 'How much does Trainerize cost?',
    a: 'As of 18 December 2026, ABC Trainerize’s pricing page shows a Free plan for 1 client, Grow at $9/month (2 client seats) and Pro at $23/month (5 client seats), scaling with client seats; its pricing FAQ quotes $10 and $25 a month and says annual billing saves 10%. All prices are in USD and subject to applicable taxes, and several capabilities are priced as add-ons. Check trainerize.com/pricing for the live toggle and terms.',
  },
  {
    q: 'Is Trainerize priced for India?',
    a: 'Trainerize lists its prices in USD and says prices are subject to applicable taxes. If you are in India, check the current exchange rate, tax and add-on costs before deciding. MY PT STUDIO lists its prices in INR and includes UPI and cash payment tracking, GST-aware invoices and WhatsApp follow-ups for your clients.',
  },
  {
    q: 'How is MY PT STUDIO different from Trainerize?',
    a: 'Both platforms cover client tracking and programme delivery, and Trainerize publishes a global coaching feature set with mobile apps and add-ons. MY PT STUDIO brings the operations an Indian PT studio uses daily — assessments and PAR-Q, attendance and QR check-in, UPI and cash verification, dues and invoices, WhatsApp reminders and a client Member Login — into one INR-priced workspace. Compare the features you actually need.',
  },
];

export const TRIAL_FAQ: FaqItem[] = [
  {
    q: 'When does the free trial start?',
    a: 'Your trial starts the day our team approves your studio — not when you submit this form, so you do not lose days waiting for review.',
  },
  {
    q: 'Do I need a card to apply?',
    a: 'No card is required to create your studio account or start the trial.',
  },
  {
    q: 'What happens after I apply?',
    a: 'Your application goes into a review queue and our team reviews every new studio. Once you are approved, you sign in with the password you created here.',
  },
  {
    q: 'What can I use during the trial?',
    a: 'The working platform for your studio: client records, PAR-Q and assessments, workout and nutrition builders, AI drafts to review, sessions and QR check-in, UPI and cash payment tracking, invoices, dues and WhatsApp reminders.',
  },
  {
    q: 'How much does it cost after the trial?',
    a: 'Plans are priced in INR and listed live on the pricing page, including any active launch offer. You choose a plan after trying the platform with your own clients.',
  },
];

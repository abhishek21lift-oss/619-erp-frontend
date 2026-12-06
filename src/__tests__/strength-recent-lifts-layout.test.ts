// At 390 px the Recent Lifts row squeezed its two halves until the date broke
// mid-token ("2026-12-\n05") and "1RM: 120 kg" split. The row now wraps as a
// whole — the measurements move to their own line — and each value stays on
// one line. Pinned as a source check, like the other wizard-structure tests:
// mounting this page (client picker, API, strength form) is out of proportion
// to the layout being guarded.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const page = stripComments(fs.readFileSync(
  path.join(process.cwd(), 'src/app/(chrome)/pt-os/strength-tracking/page.tsx'),
  'utf8',
));
const row = page.slice(page.indexOf('function HistoryRow'));

describe('a recent lift stays readable on a phone', () => {
  it('lets the row wrap instead of crushing its columns', () => {
    expect(row).toMatch(/flex flex-wrap items-center justify-between/);
    expect(row).toMatch(/div className="flex flex-wrap items-center gap-3/);
  });

  it('never breaks a date or a measurement mid-token', () => {
    expect(row).toMatch(/whitespace-nowrap[^>]*>\{log\.log_date\}/);
    expect(row).toMatch(/whitespace-nowrap[^>]*>\{log\.weight_kg\} kg/);
    expect(row).toMatch(/whitespace-nowrap[^>]*>\s*<TrendingUp[^>]*\/> 1RM: \{log\.one_rm_estimate\} kg/);
  });
});

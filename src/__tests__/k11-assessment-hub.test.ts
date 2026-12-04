import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const page = fs.readFileSync(
  path.join(process.cwd(), 'src/app/(chrome)/pt-os/clients/[id]/page.tsx'),
  'utf8',
);
const advancedStart = page.indexOf('title="Advanced tools (outside K11)"');
const screening = page.slice(page.indexOf('title="Screening &amp; assessments"'), advancedStart);
const advanced = page.slice(advancedStart, page.indexOf('title="Reports"', advancedStart));

describe('the K11 assessment hub keeps only K11 modules', () => {
  it('lists the K11 modules in Screening & assessments', () => {
    for (const href of ['/pt-os/interview', '/pt-os/lifestyle-assessment', '/pt-os/assessment?']) {
      expect(screening).toContain(href);
    }
    for (const href of ['/pt-os/nutrition-assessment', '/pt-os/posture-assessment', '/pt-os/mobility-assessment']) {
      expect(screening).not.toContain(href);
    }
  });

  it('moves the three extra tools into Advanced tools', () => {
    expect(advancedStart).toBeGreaterThan(-1);
    for (const href of ['/pt-os/nutrition-assessment', '/pt-os/posture-assessment', '/pt-os/mobility-assessment']) {
      expect(advanced).toContain(href);
    }
  });
});

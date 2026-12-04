import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const src = fs.readFileSync(
  path.join(process.cwd(), 'src/app/(chrome)/pt-os/progress-tracking-setup/page.tsx'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('the baseline page follows the K11 baseline', () => {
  it('has no mobility or posture completion item', () => {
    for (const text of ['Mobility Baseline', 'Posture Assessment', 'mobilityAssessments', 'postureAssessments', 'mobility-assessments', 'posture-assessments']) {
      expect(src).not.toContain(text);
    }
  });

  it('keeps measurements, photos and strength, and scores only the fitness assessment', () => {
    for (const text of ['Measurements Saved', 'Photos Uploaded', 'Strength Baseline']) {
      expect(src).toContain(text);
    }
    const scores = src.slice(src.indexOf('const scores = ['), src.indexOf('const baselineScore'));
    expect(scores).toContain('overall_fitness_score');
    expect(scores).not.toContain('mobility_score');
    expect(scores).not.toContain('posture_risk_score');
  });
});

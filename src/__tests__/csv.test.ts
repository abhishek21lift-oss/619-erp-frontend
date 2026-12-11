import { describe, expect, it } from 'vitest';
import { csvCell } from '@/lib/csv';

describe('csvCell', () => {
  it('neutralises a formula prefix', () => {
    expect(csvCell('=1+1')).toBe(`"'=1+1"`);
    expect(csvCell('+1+1')).toBe(`"'+1+1"`);
    expect(csvCell('-1+1')).toBe(`"'-1+1"`);
    expect(csvCell('@SUM(A1)')).toBe(`"'@SUM(A1)"`);
  });

  it('leaves a plain negative number alone', () => {
    expect(csvCell(-5)).toBe('"-5"');
    expect(csvCell('-12.50')).toBe('"-12.50"');
  });

  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('Doe, Jane')).toBe('"Doe, Jane"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
  });

  it('writes a blank cell for null and undefined', () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
  });
});

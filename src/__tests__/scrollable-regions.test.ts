import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function sources(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '__tests__') sources(p, out); continue; }
    if (/\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('horizontally scrollable tables are keyboard reachable', () => {
  it('every <table> sits inside a named, focusable scroll region', () => {
    const missing: string[] = [];
    for (const file of sources(join(process.cwd(), 'src'))) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (!/^\s*<table\b/.test(line)) return;
        const before = lines.slice(Math.max(0, i - 8), i).join('\n');
        if (!/tabIndex=\{0\}/.test(before) || !/role="region"/.test(before) || !/aria-label=/.test(before)) {
          missing.push(`${file}:${i + 1}`);
        }
      });
    }
    expect(missing).toEqual([]);
  });
});

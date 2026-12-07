// The intended solutions must never reach a player. They live in data/solutions/, which the
// client and server code must not import, directly or through another file. This test reads
// the source files (a static check); `npm run check-bundles` checks the built bundles too.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx|css|html)$/.test(name) && !/\.test\.ts$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

describe('the bundles never include the solutions', () => {
  const files = sourceFiles(path.join(ROOT, 'src'));

  it('finds the source files', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it('no file the bundles are built from imports data/ or tools/', () => {
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      const bad = text.match(
        /(?:from|import)\s*\(?\s*['"][^'"]*(?:\/data\/|\/tools\/|data\/solutions)[^'"]*['"]/
      );
      expect(
        bad,
        `${path.relative(ROOT, file)} imports ${bad?.[0]}`
      ).toBeNull();
    }
  });

  it('the catalog file holds no solution data', () => {
    const text = readFileSync(path.join(ROOT, 'src/shared/days.ts'), 'utf8');
    expect(text).not.toMatch(/\bsolution\s*:/);
    expect(text).not.toMatch(/\btool\s*:\s*'(spark|meteor)'/);
  });
});

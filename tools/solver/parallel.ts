// The multi-core solver. It bundles worker.ts once (with Vite, which is already a
// dev dependency) into node_modules/.cache, starts one worker per core and merges the slices.
// The report is the same as solveDay() gives: the split only changes how fast it runs.

import { cpus } from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { build } from 'vite';
import type { Day } from '../../src/shared/sim';
import { mergeSlices, prepareDay } from './solver';
import type { DayReport, SliceResult } from './solver';

const root = path.resolve(import.meta.dirname, '../..');
const outDir = path.join(root, 'node_modules/.cache/dtc-solver');
let bundled: Promise<string> | undefined;

function bundleWorker(): Promise<string> {
  bundled ??= build({
    root,
    configFile: false,
    logLevel: 'silent',
    ssr: { noExternal: true },
    build: {
      ssr: path.join(root, 'tools/solver/worker.ts'),
      outDir,
      emptyOutDir: true,
      minify: false,
      target: 'node22',
      rollupOptions: { output: { format: 'es', entryFileNames: 'worker.mjs' } },
    },
  }).then(() => path.join(outDir, 'worker.mjs'));
  return bundled;
}

export async function solveDayParallel(
  day: Day,
  workers = Math.max(1, Math.min(8, cpus().length))
): Promise<DayReport> {
  const t0 = Date.now();
  const file = await bundleWorker();
  const prep = prepareDay(day);
  const slices = await Promise.all(
    Array.from(
      { length: workers },
      (_, slice) =>
        new Promise<SliceResult>((resolve, reject) => {
          const w = new Worker(file, {
            workerData: { day, slice, sliceCount: workers },
          });
          w.once('message', resolve);
          w.once('error', reject);
          w.once('exit', (code) => {
            if (code !== 0)
              reject(new Error(`solver worker exited with ${code}`));
          });
        })
    )
  );
  return mergeSlices(prep, slices, Date.now() - t0);
}

// One worker of the parallel solver. See parallel.ts.
import { parentPort, workerData } from 'node:worker_threads';
import { prepareDay, solveSlice } from './solver';
import type { Day } from '../../src/shared/sim';

const { day, slice, sliceCount } = workerData as {
  day: Day;
  slice: number;
  sliceCount: number;
};
const result = solveSlice(prepareDay(day), slice, sliceCount);
parentPort?.postMessage(result);

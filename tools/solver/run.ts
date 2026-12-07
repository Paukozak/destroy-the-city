// The command line behind `npm run validate-days`. See tools/validate-days.mjs.

import { writeFileSync } from 'node:fs';
import { DAYS } from '../../src/shared/days';
import { simulate, validateDay } from '../../src/shared/sim';
import { SOLUTIONS } from '../../data/solutions';
import { solveDayParallel } from './parallel';
import { checkGates, formatReport, verifySample } from './solver';

function option(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

export async function main(args: string[]): Promise<number> {
  const only = option(args, '--day');
  const verify = Number(option(args, '--verify') ?? 0);
  const out = option(args, '--out');
  const ids = Object.keys(DAYS)
    .filter((id) => only === undefined || id === only)
    .sort();
  if (ids.length === 0) {
    console.error(`No day matches ${only}`);
    return 1;
  }

  let failed = false;
  const blocks: string[] = [];
  for (const id of ids) {
    const day = DAYS[id];
    if (day === undefined) continue;
    const entry = SOLUTIONS[id];
    const problems: string[] = [...validateDay(day)];

    const report = await solveDayParallel(day);
    problems.push(...checkGates(report, entry?.gates));

    if (entry === undefined) {
      problems.push('no intended solution in data/solutions');
    } else {
      const run = simulate(day, entry.solution);
      if (!run.ok)
        problems.push(`intended solution is invalid: ${run.errors.join(' ')}`);
      else if (!run.stats.mission.passed)
        problems.push('intended solution does not win');
    }
    if (verify > 0) {
      const bad = verifySample(day, verify);
      if (bad > 0)
        problems.push(
          `self check: ${bad} of ${verify} samples disagree with simulate()`
        );
    }

    // Timing is printed on its own line and kept out of the saved report.
    const text = formatReport(report, entry?.gates);
    blocks.push(text);
    console.log(text);
    if (verify > 0)
      console.log(`  self check: ${verify} samples agree with simulate()`);
    console.log(`  (took ${(report.runtimeMs / 1000).toFixed(1)}s)\n`);
    if (problems.length > 0) {
      failed = true;
      console.log(`  PROBLEMS for day ${id}:`);
      for (const p of problems) console.log(`    - ${p}`);
      console.log('');
    }
  }
  if (out !== undefined) writeFileSync(out, blocks.join('\n\n') + '\n');
  console.log(
    failed ? 'validate-days: FAILED' : 'validate-days: all days pass'
  );
  return failed ? 1 : 0;
}

// npm run check-bundles
// Builds the game and fails if the built client or server code holds an intended solution or
// any solver-only text. Players can open the client bundle, so this must stay clean.
// Plain Node: Vite only loads data/solutions for us, to know what to look for.
import { createServer } from 'vite';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 1. What to look for: every solution as minified object literals, and solver-only words.
const loader = await createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
let solutions;
try {
  ({ SOLUTIONS: solutions } = await loader.ssrLoadModule(
    '/data/solutions/index.ts'
  ));
} finally {
  await loader.close();
}

const literal = (p) =>
  Object.entries(p)
    .map(([k, v]) => `${k}:${JSON.stringify(v)}`)
    .join(',');
const needles = new Set([
  'solutions/index', // the file itself, also in source maps
  'allowDirectSpark',
  'allToolsNecessary',
  'maxWinRatio',
  'minToolsNeeded',
  'winsWithout',
  'tools/solver',
]);
for (const entry of Object.values(solutions)) {
  for (const p of entry.solution) {
    // A Wind placement is only {tool,dir}: too short to point at a solution on its own.
    if (p.tool !== 'wind') needles.add(literal(p));
  }
}

// 2. Build, then scan every text file under dist/.
// The normal build command, so the devvit plugin sees exactly what `npm run build` sees.
const built = spawnSync('npm', ['run', 'build'], {
  cwd: root,
  stdio: 'inherit',
  shell: true,
});
if (built.status !== 0) {
  console.error('check-bundles: the build failed');
  process.exit(1);
}

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}
const found = [];
// Only the two bundles Devvit uploads. (dist/types holds tsc output, not a bundle.)
for (const file of ['client', 'server'].flatMap((d) =>
  files(path.join(root, 'dist', d))
)) {
  if (!/\.(js|mjs|cjs|html|css|json|map)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  for (const needle of needles) {
    if (text.includes(needle)) {
      found.push(`${path.relative(root, file)} contains "${needle}"`);
    }
  }
}
if (found.length > 0) {
  console.error('check-bundles: FAIL\n' + found.join('\n'));
  process.exit(1);
}
console.log(
  `check-bundles: OK (${needles.size} patterns, none found in dist/client or dist/server)`
);
process.exit(0);

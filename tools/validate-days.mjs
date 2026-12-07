// npm run validate-days [-- --day 003] [-- --verify 5000]
// Runs the offline solver on the catalog. Plain Node: Vite only loads the TypeScript for us
// (it resolves the extensionless imports), nothing here goes into the game bundles.
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
let code = 1;
try {
  const mod = await server.ssrLoadModule('/tools/solver/run.ts');
  code = await mod.main(process.argv.slice(2));
} finally {
  await server.close();
}
process.exit(code);

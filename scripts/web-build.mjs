import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const outputDir = path.join(rootDir, 'dist-web');

const excludedDirectories = new Set([
  '.git', '.github', '.claude', 'node_modules', 'src-tauri', 'dist', 'dist-web',
  'scripts', 'tests', 'test', 'blender', 'docs', 'contract', 'release-artifacts',
]);
const excludedRootFiles = new Set([
  '.gitignore', '.vercelignore', 'package.json', 'package-lock.json',
  'pnpm-lock.yaml', 'yarn.lock', 'serve.py', 'MANIFESTO.md', 'vercel.json',
]);

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

for (const entry of await readdir(rootDir, { withFileTypes: true })) {
  if (entry.name.startsWith('.')) continue;
  if (entry.isDirectory() && excludedDirectories.has(entry.name)) continue;
  if (entry.isFile() && (excludedRootFiles.has(entry.name) || entry.name.endsWith('.md'))) continue;
  await cp(path.join(rootDir, entry.name), path.join(outputDir, entry.name), { recursive: true });
}

const ignoredMaterialPaths = (await readFile(path.join(rootDir, '.vercelignore'), 'utf8'))
  .split(/\r?\n/)
  .map(line => line.trim())
  .filter(line => line.startsWith('assets/bank/') && !line.includes('*'));
for (const relativePath of ignoredMaterialPaths) {
  await rm(path.join(outputDir, relativePath), { force: true });
}

const checkoutUrl = process.env.VITE_SOMA_CHECKOUT_URL?.trim() || '';
if (checkoutUrl && !/^https?:\/\//.test(checkoutUrl)) {
  throw new Error('VITE_SOMA_CHECKOUT_URL must use http:// or https://');
}
const landingPath = path.join(outputDir, 'landing.html');
const landing = await readFile(landingPath, 'utf8');
await writeFile(
  landingPath,
  landing.replace('"__SOMA_CHECKOUT_URL__"', JSON.stringify(checkoutUrl)),
  'utf8',
);

for (const required of ['index.html', 'landing.html', 'src/web-demo.js']) {
  const info = await stat(path.join(outputDir, required)).catch(() => null);
  if (!info?.isFile()) throw new Error(`Web build missing ${required}`);
}

console.log(`SOMA web frontend prepared at ${outputDir}`);

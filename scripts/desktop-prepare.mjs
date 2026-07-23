import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const distDir = path.join(rootDir, 'dist');

const excludedDirectories = new Set([
  '.git',
  '.github',
  '.claude',
  'node_modules',
  'src-tauri',
  'dist',
  'scripts',
  'tests',
  'test',
  'blender',
  'docs',
  'release-artifacts',
]);

const excludedRootFiles = new Set([
  '.gitignore',
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
]);

async function copyRuntimeEntry(entry) {
  if (entry.name.startsWith('.')) return;
  if (entry.isDirectory() && excludedDirectories.has(entry.name)) return;
  if (entry.isFile() && excludedRootFiles.has(entry.name)) return;

  const source = path.join(rootDir, entry.name);
  const destination = path.join(distDir, entry.name);
  await cp(source, destination, { recursive: true });
}

await rm(distDir, { recursive: true, force: true });
await mkdir(distDir, { recursive: true });

const entries = await readdir(rootDir, { withFileTypes: true });
for (const entry of entries) {
  await copyRuntimeEntry(entry);
}

const indexPath = path.join(distDir, 'index.html');
const indexStats = await stat(indexPath).catch(() => null);
if (!indexStats?.isFile()) {
  throw new Error('Desktop preparation failed: dist/index.html was not created.');
}

console.log(`SOMA desktop frontend prepared at ${distDir}`);

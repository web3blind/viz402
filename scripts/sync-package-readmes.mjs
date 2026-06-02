import { copyFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootReadme = resolve(root, 'README.md');
const packageDirs = ['core', 'server', 'client', 'express'].map((name) =>
  resolve(root, 'packages', name),
);

if (!existsSync(rootReadme)) {
  throw new Error(`Root README not found: ${rootReadme}`);
}

for (const packageDir of packageDirs) {
  if (!existsSync(packageDir)) {
    throw new Error(`Package directory not found: ${packageDir}`);
  }
  copyFileSync(rootReadme, resolve(packageDir, 'README.md'));
}

import { copyFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const app = fileURLToPath(new URL('../', import.meta.url));
const root = resolve(app, '..');
const files = await readdir(resolve(app, 'dist/app/browser'));
for (const name of files.filter(name => name === 'index.html' || name.endsWith('.js') || name.endsWith('.css'))) {
  await copyFile(resolve(app, 'dist/app/browser', name), resolve(root, name));
}
await copyFile(resolve(app, 'dist/app/3rdpartylicenses.txt'), resolve(root, '3rdpartylicenses.txt'));

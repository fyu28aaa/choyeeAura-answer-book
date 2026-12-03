import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const app = fileURLToPath(new URL('../', import.meta.url));
const root = resolve(app, '..');
for (const name of ['index.html', 'main.js', 'styles.css']) {
  await copyFile(resolve(app, 'dist/app/browser', name), resolve(root, name));
}
await copyFile(resolve(app, 'dist/app/3rdpartylicenses.txt'), resolve(root, '3rdpartylicenses.txt'));

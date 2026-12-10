import { cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
await mkdir(resolve(root, 'dist'), { recursive: true });
await cp(resolve(root, 'public', 'sw.js'), resolve(root, 'dist', 'sw.js'));
await cp(resolve(root, 'public', 'offline.html'), resolve(root, 'dist', 'offline.html'));
console.log('Copied offline web assets to dist.');

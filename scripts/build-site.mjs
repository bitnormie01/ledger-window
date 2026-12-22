// Puts the static page in site/: the three files in public/, the samples, and the bundled script.
import { cp, mkdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';

await rm('site', { recursive: true, force: true });
await mkdir('site');
await cp('public', 'site', { recursive: true });
await cp('sample', 'site/sample', { recursive: true });
await build({
  entryPoints: ['src/web.ts'],
  outfile: 'site/app.js',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  legalComments: 'linked',
});

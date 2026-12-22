import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { main } from '../src/cli.js';
import { serve } from '../src/serve.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('the command line exits 0 for a complete export and 1 for a short one', async (t) => {
  t.mock.method(console, 'log', () => {});
  const samples = JSON.parse(readFileSync(`${root}sample/samples.json`, 'utf8')) as Record<string, string>[];
  for (const s of samples) {
    const argv = [`${root}sample/${s['file']}`, '--from', `${s['from']}`, '--to', `${s['to']}`, '--tx', s['txHash']!];
    const code = await main([...argv, '--proof', `${root}sample/proof.json`]);
    assert.equal(code, s['id'] === 'complete' ? 0 : 1, s['id']);
  }
});

test('the static server serves the built page and nothing outside it', async (t) => {
  const server = serve(`${root}site`.replaceAll('/', process.platform === 'win32' ? '\\' : '/')).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const path of ['/', '/app.js', '/sample/samples.json']) assert.equal((await fetch(at + path)).status, 200, path);
  for (const path of ['/..%2fpackage.json', '/nope', '/app.js.LEGAL.txt']) {
    assert.equal((await fetch(at + path)).status, 404, path);
  }
});

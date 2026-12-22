import assert from 'node:assert/strict';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { app } from '../src/server.js';
import { OMITTED, SAMPLE_DIR, fakeHorizon, sample } from './fixtures.js';

const server = app(SAMPLE_DIR, fakeHorizon());
let base = '';
before(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const post = (body: string, type = 'application/json') =>
  fetch(`${base}/api/check`, { method: 'POST', headers: { 'content-type': type }, body });

test('serves the page with a restrictive content security policy', async () => {
  for (const path of ['/', '/app.js', '/style.css']) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-security-policy'), "default-src 'self'; img-src data:");
  }
  assert.equal((await fetch(`${base}/../package.json`)).status, 404);
  assert.equal((await fetch(`${base}/sample/evidence.json`)).status, 404);
});

test('describes the sample and checks an export', async () => {
  const info = (await (await fetch(`${base}/api/sample`)).json()) as Record<string, any>;
  assert.equal(info['sequences'].length, 5);
  assert.equal(info['txHash'], sample().txHash);
  assert.equal(info['omitted'], OMITTED);
  for (const mode of ['live', 'replay']) {
    const report = (await (await post(JSON.stringify({ export: OMITTED, mode }))).json()) as Record<string, any>;
    assert.equal(report['mode'], mode);
    assert.equal(report['coverage'].status, 'missing');
    assert.equal(report['receipt'].status, 'verified');
  }
});

test('refuses foreign hosts, form posts, bad input and large bodies', async () => {
  const status = await new Promise<number | undefined>((resolve) => {
    request(`${base}/api/sample`, { headers: { host: 'example.com' } }, (res) => resolve(res.statusCode)).end();
  });
  assert.equal(status, 403);
  assert.equal((await post('{}', 'text/plain')).status, 415);
  assert.equal((await post('nonsense')).status, 400);
  assert.equal((await post(JSON.stringify({ export: OMITTED, mode: 'other' }))).status, 400);
  assert.equal((await post(JSON.stringify({ export: 'x'.repeat(40_000), mode: 'live' }))).status, 413);
});

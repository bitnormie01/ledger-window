/** Real Testnet bytes from sample/, checked offline; some tests alter them to see the check fail. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { check, headline } from '../src/check.js';
import { HORIZON, horizonSource, parseProof, proofSource, emptyProof, recording, type Fetch, type Proof } from '../src/source.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (name: string) => readFileSync(`${root}sample/${name}`, 'utf8');
const samples = JSON.parse(read('samples.json')) as { id: string; file: string; from: number; to: number; txHash: string }[];
const proof = (): Proof => parseProof(read('proof.json'));

function sample(id: string) {
  const s = samples.find((entry) => entry.id === id)!;
  return { exportText: read(s.file), from: s.from, to: s.to, txHash: s.txHash };
}
const run = (id: string, bundle = proof()) => check(sample(id), proofSource(bundle));

test('one default ledger query returns 10 of 30 ledgers, and misses the marker', async () => {
  const report = await run('ledger-page');
  assert.equal(report.status, 'incomplete');
  assert.equal(report.missingLedgers.length, 20);
  assert.equal(report.transaction?.status === 'verified' && report.transaction.inExport, false);
});

test('a default transaction query leaves transactions out; a complete one does not', async () => {
  assert.equal((await run('default-page')).missingTransactions, 18);
  const failed = await run('failed-left-out');
  assert.equal(failed.missingTransactions, 1);
  assert.deepEqual(failed.transaction?.status === 'verified' && [failed.transaction.successful, failed.transaction.inExport], [false, false]);
  const complete = await run('complete');
  assert.equal(complete.status, 'complete');
  assert.equal(headline(complete), 'Complete: every transaction of 1 ledger is listed');
});

test('a row that differs from the real ledger is reported as wrong', async () => {
  const request = sample('ledger-page');
  const page = JSON.parse(request.exportText);
  page._embedded.records[0].hash = '0'.repeat(64);
  page._embedded.records[1].successful_transaction_count += 1;
  const report = await check({ ...request, exportText: JSON.stringify(page) }, proofSource(proof()));
  assert.deepEqual(report.ledgers.filter((l) => l.state === 'wrong').length, 2);
});

test('without a stated range, only gaps between the rows can be seen', async () => {
  const { exportText } = sample('ledger-page');
  const report = await check({ exportText }, proofSource(proof()));
  assert.equal(report.status, 'complete');
  assert.equal(report.rangeFromFile, true);
});

test('altered evidence is not believed', async () => {
  const marker = sample('complete').txHash;
  const tampered: [string, (p: Proof) => void][] = [
    ['a result removed', (p) => void p.results['6387374']!.pop()],
    ['a result edited', (p) => (p.results['6387374']![0]![1] = p.results['6387374']![1]![1])],
    ['a header swapped', (p) => (p.headers['6387374'] = p.headers['6387373']!)],
    ['a ledger missing from the bundle', (p) => void delete p.headers['6387374']],
  ];
  for (const [what, alter] of tampered) {
    const bundle = proof();
    alter(bundle);
    const report = await run('complete', bundle);
    assert.equal(report.status, 'not-verified', what);
    assert.equal(report.ledgers.length, 0, what);
  }
  const bundle = proof();
  bundle.transactions[marker]!.envelopeXdr = Object.values(bundle.transactions)[1]!.envelopeXdr;
  assert.equal((await run('complete', bundle)).transaction?.status, 'not-verified');
});

test('rows the ledger does not hold, and ranges too large, reject the file', async () => {
  const request = { exportText: `ledger,transaction_hash\n6387374,${'0'.repeat(64)}` };
  assert.equal((await check(request, proofSource(proof()))).status, 'rejected');
  const huge = await check({ exportText: 'sequence\n5', from: 2, to: 5000 }, proofSource(proof()));
  assert.match(huge.reason!, /limit/);
});

test('the live client reads Horizon pages and the recording replays the same answer', async () => {
  const bundle = proof();
  const sequences = Object.keys(bundle.headers).map(Number);
  const asked: string[] = [];
  const fake: Fetch = async (input) => {
    const url = new URL(String(input));
    assert.equal(url.origin, HORIZON);
    asked.push(url.pathname);
    const list = (records: unknown[]) => Response.json({ _embedded: { records } });
    const [, kind, id] = url.pathname.split('/');
    if (url.pathname === '/') return Response.json({ network_passphrase: 'Test SDF Network ; September 2015' });
    if (kind === 'transactions') {
      const record = bundle.transactions[id!]!;
      return Response.json({ envelope_xdr: record.envelopeXdr, ledger: record.ledger });
    }
    if (id) return list(bundle.results[id]!.map(([hash, result_xdr]) => ({ hash, result_xdr })));
    const first = Number(BigInt(url.searchParams.get('cursor')!) >> 32n) + 1;
    const wanted = sequences.filter((s) => s >= first).slice(0, Number(url.searchParams.get('limit')));
    return list(wanted.map((s) => ({ header_xdr: bundle.headers[s], paging_token: (BigInt(s) << 32n).toString() })));
  };
  const saved = emptyProof();
  const live = await check(sample('ledger-page'), recording(horizonSource(fake), saved));
  assert.deepEqual(await check(sample('ledger-page'), proofSource(saved)), live);
  assert.equal(live.missingLedgers.length, 20);
  assert.ok(asked.includes('/ledgers'));
});

test('an unreachable, limited or wrong-network server verifies nothing', async () => {
  const answers: Fetch[] = [
    async () => Promise.reject(new Error('offline')),
    async () => new Response('', { status: 429 }),
    async () => new Response('', { status: 404 }),
    async () => Response.json({ network_passphrase: 'Public Global Stellar Network ; September 2015' }),
  ];
  for (const fake of answers) {
    assert.equal((await check(sample('complete'), horizonSource(fake))).status, 'not-verified');
  }
});

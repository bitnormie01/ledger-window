import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, type Report } from '../src/check.js';
import { INTACT, LEDGERS, MARKED, OMITTED, fakeHorizon, rebuild, sample } from './fixtures.js';

const live = (fetchImpl = fakeHorizon(), text = OMITTED) => check(text, sample(), { mode: 'live', fetchImpl });
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const txPath = `/transactions/${sample().txHash}`;

function bothUnverified(report: Report, message: RegExp) {
  assert.equal(report.coverage.status, 'not-verified');
  assert.equal(report.receipt.status, 'not-verified');
  assert.match((report.receipt as { reason: string }).reason, message);
  assert.deepEqual(report.checks, []);
}

function receiptOnlyUnverified(report: Report, message: RegExp) {
  assert.equal(report.coverage.status, 'missing', 'separately valid coverage is kept');
  assert.equal(report.receipt.status, 'not-verified');
  assert.match((report.receipt as { reason: string }).reason, message);
}

test('live and replay agree: one ledger missing, and the transaction is in it', async () => {
  for (const report of [await live(), await check(OMITTED, sample(), { mode: 'replay' })]) {
    assert.deepEqual(report.coverage, {
      status: 'missing',
      present: LEDGERS.filter((l) => l !== MARKED).map((l) => l.sequence),
      missing: [MARKED.sequence],
    });
    assert.equal(report.receipt.status, 'verified');
    assert.equal(report.receipt.status === 'verified' && report.receipt.inMissingLedger, true);
  }
});

test('the intact export is complete and the transaction is in a present ledger', async () => {
  const report = await live(fakeHorizon(), INTACT);
  assert.equal(report.coverage.status, 'complete');
  assert.equal(report.receipt.status === 'verified' && report.receipt.inMissingLedger, false);
});

test('replay says replay and never calls the network', async () => {
  const forbidden = () => assert.fail('replay must not fetch');
  const report = await check(OMITTED, sample(), { mode: 'replay', fetchImpl: forbidden });
  assert.equal(report.mode, 'replay');
  assert.equal(report.capturedAt, sample().capturedAt);
  assert.ok(!report.checks.some((line) => line.includes('just now')));
});

test('a bad file still gets the transaction looked up, with no claim about the file', async () => {
  const report = await live(fakeHorizon(), 'garbage');
  assert.equal(report.coverage.status, 'rejected');
  assert.equal(report.receipt.status === 'verified' && report.receipt.inMissingLedger, null);
});

test('Horizon calling a transaction successful does not stand in for evidence', async () => {
  for (const envelope_xdr of ['', 'garbage', undefined]) {
    const fetchImpl = fakeHorizon(sample(), (path) =>
      path === txPath ? reply({ envelope_xdr, ledger: MARKED.sequence, successful: true }) : undefined,
    );
    receiptOnlyUnverified(await live(fetchImpl), /envelope/);
  }
});

test('a contradicting or missing transaction record is not verified', async () => {
  const record = { envelope_xdr: sample().envelopeXdr, ledger: MARKED.sequence, successful: true };
  const cases: [unknown, number, RegExp][] = [
    [{ ...record, ledger: MARKED.sequence + 1 }, 200, /contradicts itself/],
    [{ ...record, successful: false }, 200, /contradicts itself/],
    [{ ...record, ledger: undefined }, 200, /incomplete/],
    [{}, 404, /reset or retention/],
    [{}, 500, /status 500/],
  ];
  for (const [body, status, message] of cases) {
    const fetchImpl = fakeHorizon(sample(), (path) => (path === txPath ? reply(body, status) : undefined));
    receiptOnlyUnverified(await live(fetchImpl), message);
  }
});

test('an unreachable, rate-limited, wrong-network or reset source verifies nothing', async () => {
  const down = () => Promise.reject(new TypeError('fetch failed'));
  bothUnverified(await live(down), /could not be reached/);
  bothUnverified(await live(fakeHorizon(sample(), () => reply({}, 429))), /rate limiting/);
  bothUnverified(await live(fakeHorizon(sample(), () => reply({ network_passphrase: 'other' }))), /not on Stellar Testnet/);
  bothUnverified(await live(fakeHorizon(sample(), (p) => (p.startsWith('/ledgers/') ? reply({}, 404) : undefined))), /reset or retention/);

  const rewritten = sample();
  rewritten.ledgers = rebuild(rewritten.ledgers, 0, []);
  bothUnverified(await live(fakeHorizon(rewritten)), /differs from the saved one/);
});

test('a slow source times out instead of showing an earlier result', async () => {
  const slow = (_input: unknown, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      const keepAlive = setTimeout(() => {}, 5_000);
      init!.signal!.addEventListener('abort', () => {
        clearTimeout(keepAlive);
        reject(new Error('aborted'));
      });
    });
  bothUnverified(await check(OMITTED, sample(), { mode: 'live', fetchImpl: slow, timeoutMs: 20 }), /timed out/);
});

test('damaged saved evidence verifies nothing, in either mode', async () => {
  const damaged = sample();
  damaged.ledgers[0]!.results.pop();
  for (const mode of ['replay', 'live'] as const) {
    bothUnverified(await check(OMITTED, damaged, { mode, fetchImpl: fakeHorizon() }), /do not match its header/);
  }
});

test('ledgers with more than one page of transactions are read completely', async () => {
  const [hash, result] = sample().ledgers[0]!.results[0]!;
  const many = Array.from({ length: 450 }, (_, i) => [i.toString(16).padStart(64, '0'), result] as [string, string]);
  const evidence = sample();
  evidence.ledgers = rebuild(evidence.ledgers, 0, [[hash, result], ...many]);
  const report = await check(OMITTED, evidence, { mode: 'live', fetchImpl: fakeHorizon(evidence) });
  assert.equal(report.receipt.status, 'verified');
  assert.equal(report.ledgers[0]!.sequence, LEDGERS[0]!.sequence);
});

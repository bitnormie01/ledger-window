import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rejected, parseExport } from '../src/export.js';

const hash = 'ab'.repeat(32);
const row = { sequence: 7, hash, closedAt: '2026-12-22T17:28:37Z', successful: 3 };

test('the same ledger row is read from every supported shape', () => {
  const horizon = { sequence: 7, hash, closed_at: '2026-12-22T17:28:37Z', successful_transaction_count: 3 };
  const bigQuery = `"ledger_sequence","ledger_hash","closed_at","successful_transaction_count"\n7,${hash.toUpperCase()},2026-12-22 17:28:37 UTC,3`;
  const shapes = [
    bigQuery,
    `sequence;hash;closed_at;tx_success_count\n7;${hash};2026-12-22T17:28:37Z;3`,
    `sequence\thash\tclosed_at\tsuccessful_transaction_count\n7\t${hash}\t2026-12-22T17:28:37Z\t3`,
    JSON.stringify([horizon]),
    JSON.stringify({ _embedded: { records: [horizon] } }),
    JSON.stringify({ ledgers: [horizon] }),
    `${JSON.stringify(horizon)}\n${JSON.stringify({ ...horizon, sequence: 8 })}`,
  ];
  for (const text of shapes) {
    const parsed = parseExport(text);
    assert.equal(parsed.kind, 'ledgers', text);
    assert.deepEqual(parsed.rows[0], row, text);
  }
  const rpc = { result: { ledgers: [{ sequence: 7, hash, ledgerCloseTime: '1798000000' }] } };
  assert.deepEqual(parseExport(JSON.stringify(rpc)).rows[0], { sequence: 7, hash, closedAt: '2026-12-23T04:26:40Z' });
});

test('transaction exports are recognised, and repeated rows (operation exports) are allowed', () => {
  for (const text of [
    `ledger,transaction_hash\n7,${hash}\n7,${hash}`,
    `ledger,hash\n7,${hash}`,
    JSON.stringify({ result: { transactions: [{ txHash: hash, ledger: 7 }] } }),
    JSON.stringify([{ hash, ledger: 7, source_account: 'G' }]),
  ]) {
    const parsed = parseExport(text);
    assert.equal(parsed.kind, 'transactions', text);
    assert.deepEqual(parsed.rows[0], { hash, ledger: 7 });
  }
});

test('unreadable files are rejected whole', () => {
  for (const text of [
    '',
    'sequence,hash',
    'sequence\nseven',
    'sequence\n7\n7',
    'sequence,hash\n7,abc',
    'sequence,hash\n7',
    'a,b\n1,2',
    'sequence\n"7',
    '{"nothing":1}',
    '[1,2]',
    '{not json',
    'sequence,closed_at\n7,yesterday',
  ]) {
    assert.throws(() => parseExport(text), Rejected, text);
  }
});

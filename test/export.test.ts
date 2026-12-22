import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rejected, compare, parseExport, toCsv, toJson } from '../src/export.js';
import { INTACT, LEDGERS, MARKED, OMITTED, OMITTED_CSV, exportOf, rows } from './fixtures.js';

const rejected = (text: string, message: RegExp) =>
  assert.throws(
    () => compare(parseExport(text), LEDGERS),
    (error) => error instanceof Rejected && message.test(error.message),
  );
const all = LEDGERS.map((ledger) => ledger.sequence);
const [first, second, third, fourth, fifth] = rows() as [any, any, any, any, any];

test('the intact sample has all five, the omitted one lacks the marked ledger', () => {
  assert.deepEqual(compare(parseExport(INTACT), LEDGERS), { present: all, missing: [] });
  for (const text of [OMITTED, OMITTED_CSV]) {
    assert.deepEqual(compare(parseExport(text), LEDGERS).missing, [MARKED.sequence]);
  }
});

test('the committed samples are exactly what the evidence says', () => {
  const without = LEDGERS.filter((ledger) => ledger !== MARKED);
  assert.equal(INTACT, toJson(LEDGERS));
  assert.equal(OMITTED, toJson(without));
  assert.equal(OMITTED_CSV, toCsv(without));
});

test('an empty export is missing all five; a byte-order mark and CRLF are harmless', () => {
  assert.deepEqual(compare(parseExport(exportOf([])), LEDGERS).missing, all);
  assert.equal(parseExport('﻿' + OMITTED_CSV.replaceAll('\n', '\r\n')).length, 4);
});

test('a repeated row is rejected, never counted as coverage or as a gap', () => {
  rejected(exportOf([first, second, second, fourth, fifth]), /repeats row 2/);
  rejected(exportOf([first, second, { ...second, successful_transaction_count: 0 }, fourth, fifth]), /repeats row 2/);
  rejected(exportOf([first, second, third, fourth, first]), /repeats row 1/);
});

test('out-of-order, foreign and conflicting rows are rejected', () => {
  rejected(exportOf([second, first]), /ascending/);
  rejected(exportOf([{ ...first, sequence: first.sequence - 1 }]), /outside the expected window/);
  // Same length as a complete file, but one row is not the real ledger.
  rejected(exportOf([first, second, { ...third, hash: first.hash }, fourth, fifth]), /hash does not match/);
  rejected(exportOf([{ ...first, closed_at: '2020-01-01T00:00:00Z' }]), /closed_at does not match/);
  rejected(exportOf([{ ...first, successful_transaction_count: 0 }]), /successful_transaction_count does not match/);
});

test('wrong network, extra fields, bad types and oversize files are rejected', () => {
  rejected(exportOf([first], 'Public Global Stellar Network ; September 2015'), /not declared as Stellar Testnet/);
  rejected(exportOf([{ ...first, note: 'x' }]), /exactly the fields/);
  rejected(exportOf([{ ...first, sequence: String(first.sequence) }]), /positive whole number/);
  rejected(exportOf([{ ...first, sequence: 1.5 }]), /positive whole number/);
  rejected(exportOf([{ ...first, sequence: 2 ** 53 }]), /positive whole number/);
  rejected(exportOf([{ ...first, successful_transaction_count: -1 }]), /0 or more/);
  rejected(exportOf([{ ...first, hash: 'zz' }]), /64 lowercase hex/);
  rejected(exportOf([first, second, third, fourth, fifth, fifth]), /6 rows/);
  rejected('{"ledgers": []}', /exactly "network" and "ledgers"/);
  rejected('{broken', /not valid JSON/);
  rejected('sequence,hash\n1,2', /header line/);
  rejected(OMITTED_CSV + '1,2,3\n', /expected 4 values/);
  rejected(' '.repeat(20_000), /larger than 16 KB/);
});

/**
 * The file under test: a small export of ledger header rows, as JSON or CSV.
 * It is never repaired, sorted or de-duplicated; anything odd rejects it whole.
 */
import { NETWORK, WINDOW, type Ledger } from './chain.js';

export const MAX_EXPORT_BYTES = 16 * 1024;
const COLUMNS = ['sequence', 'hash', 'closed_at', 'successful_transaction_count'] as const;

export interface Row {
  sequence: number;
  hash: string;
  closedAt: string;
  successful: number;
}

/** A file that cannot be trusted to say what it covers. */
export class Rejected extends Error {}

export interface Coverage {
  present: number[];
  missing: number[];
}

function row(cells: Record<string, unknown>, label: string): Row {
  const keys = Object.keys(cells);
  if (keys.length !== COLUMNS.length || !COLUMNS.every((c) => keys.includes(c))) {
    throw new Rejected(`${label}: expected exactly the fields ${COLUMNS.join(', ')}`);
  }
  const { sequence, hash, closed_at: closedAt, successful_transaction_count: successful } = cells;
  if (typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Rejected(`${label}: sequence must be a positive whole number`);
  }
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) {
    throw new Rejected(`${label}: hash must be 64 lowercase hex characters`);
  }
  if (typeof closedAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(closedAt)) {
    throw new Rejected(`${label}: closed_at must look like 2026-01-31T12:00:00Z`);
  }
  if (typeof successful !== 'number' || !Number.isSafeInteger(successful) || successful < 0) {
    throw new Rejected(`${label}: successful_transaction_count must be a whole number, 0 or more`);
  }
  return { sequence, hash, closedAt, successful };
}

function parseJson(text: string): Row[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Rejected('the file is not valid JSON');
  }
  const top = data as { network?: unknown; ledgers?: unknown } | null;
  if (typeof top !== 'object' || top === null || Object.keys(top).sort().join() !== 'ledgers,network') {
    throw new Rejected('expected a JSON object with exactly "network" and "ledgers"');
  }
  if (top.network !== NETWORK) throw new Rejected(`the file is not declared as Stellar Testnet ("${NETWORK}")`);
  if (!Array.isArray(top.ledgers)) throw new Rejected('"ledgers" must be a list');
  return top.ledgers.map((entry, i) => {
    if (typeof entry !== 'object' || entry === null) throw new Rejected(`row ${i + 1}: not an object`);
    return row(entry as Record<string, unknown>, `row ${i + 1}`);
  });
}

function parseCsv(text: string): Row[] {
  const [head, ...lines] = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  if (head?.trim() !== COLUMNS.join(',')) throw new Rejected(`the CSV header line must be ${COLUMNS.join(',')}`);
  return lines.map((line, i) => {
    const cells = line.split(',').map((cell) => cell.trim());
    if (cells.length !== COLUMNS.length) throw new Rejected(`row ${i + 1}: expected ${COLUMNS.length} values`);
    const [sequence = '', hash = '', closedAt = '', successful = ''] = cells;
    const whole = (value: string) => (/^\d+$/.test(value) ? Number(value) : value);
    return row(
      { sequence: whole(sequence), hash, closed_at: closedAt, successful_transaction_count: whole(successful) },
      `row ${i + 1}`,
    );
  });
}

export function parseExport(text: string): Row[] {
  if (Buffer.byteLength(text) > MAX_EXPORT_BYTES) throw new Rejected('the file is larger than 16 KB');
  const body = text.replace(/^﻿/, '').trim();
  const rows = body.startsWith('{') ? parseJson(body) : parseCsv(body);
  if (rows.length > WINDOW) throw new Rejected(`the file has ${rows.length} rows; a window is ${WINDOW} ledgers`);
  rows.forEach((current, i) => {
    const earlier = rows.findIndex((other) => other.sequence === current.sequence);
    if (earlier < i) {
      throw new Rejected(`row ${i + 1}: ledger ${current.sequence} repeats row ${earlier + 1}`);
    }
    if (i > 0 && current.sequence < rows[i - 1]!.sequence) {
      throw new Rejected(`row ${i + 1}: rows must be in ascending ledger order`);
    }
  });
  return rows;
}

/** Every row must match its verified ledger exactly; only then is anything called missing. */
export function compare(rows: Row[], ledgers: Ledger[]): Coverage {
  for (const current of rows) {
    const real = ledgers.find((ledger) => ledger.sequence === current.sequence);
    if (!real) throw new Rejected(`ledger ${current.sequence} is outside the expected window`);
    const differs = [
      current.hash !== real.hash && 'hash',
      current.closedAt !== real.closedAt && 'closed_at',
      current.successful !== real.successful && 'successful_transaction_count',
    ].filter(Boolean);
    if (differs.length > 0) {
      throw new Rejected(`ledger ${current.sequence}: ${differs.join(' and ')} does not match the real ledger`);
    }
  }
  const have = new Set(rows.map((current) => current.sequence));
  const all = ledgers.map((ledger) => ledger.sequence);
  return { present: all.filter((seq) => have.has(seq)), missing: all.filter((seq) => !have.has(seq)) };
}

export function toJson(ledgers: Ledger[]): string {
  const rows = ledgers.map((l) => ({
    sequence: l.sequence,
    hash: l.hash,
    closed_at: l.closedAt,
    successful_transaction_count: l.successful,
  }));
  return JSON.stringify({ network: NETWORK, ledgers: rows }, null, 2) + '\n';
}

export function toCsv(ledgers: Ledger[]): string {
  const lines = ledgers.map((l) => [l.sequence, l.hash, l.closedAt, l.successful].join(','));
  return [COLUMNS.join(','), ...lines].join('\n') + '\n';
}

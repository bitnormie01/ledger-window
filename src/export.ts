/**
 * The file under test. It may list ledgers or transactions, as CSV/TSV, JSON,
 * newline-delimited JSON, a Horizon page or a Stellar RPC response. It is never
 * repaired, sorted or filled in; anything unreadable rejects it whole.
 */
export const MAX_EXPORT_BYTES = 4 * 1024 * 1024;

export interface LedgerRow {
  sequence: number;
  hash?: string;
  closedAt?: string;
  successful?: number;
}

export interface TxRow {
  hash: string;
  ledger?: number;
}

export type Parsed =
  | { kind: 'ledgers'; format: string; rows: LedgerRow[] }
  | { kind: 'transactions'; format: string; rows: TxRow[] };

/** A file that cannot be trusted to say what it covers. */
export class Rejected extends Error {}

type Cells = Record<string, unknown>;

const pick = (cells: Cells, ...names: string[]): unknown => {
  for (const name of names) {
    const value = cells[name];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
};

function whole(value: unknown, what: string): number {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) {
    throw new Rejected(`${what} must be a whole number, got ${JSON.stringify(value)}`);
  }
  return n;
}

function hex64(value: unknown, what: string): string {
  const text = String(value).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(text)) throw new Rejected(`${what} must be 64 hex characters`);
  return text;
}

/** Accepts ISO text, "2026-01-31 12:00:00 UTC" and Unix seconds. */
function time(value: unknown, what: string): string {
  const text = String(value).trim().replace(' UTC', 'Z').replace(' ', 'T');
  const zoned = /(Z|[+-]\d\d(:?\d\d)?)$/.test(text) ? text : `${text}Z`;
  const date = new Date(/^\d+$/.test(text) ? Number(text) * 1000 : zoned);
  if (Number.isNaN(date.getTime())) throw new Rejected(`${what} is not a time: ${JSON.stringify(value)}`);
  return date.toISOString().replace(/\.\d+Z$/, 'Z');
}

/** One CSV line, honouring double quotes. Quoted line breaks are not supported. */
function split(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (line[i + 1] === '"') cell += line[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === separator) {
      cells.push(cell.trim());
      cell = '';
    } else cell += c;
  }
  if (quoted) throw new Rejected('a quoted value is never closed');
  cells.push(cell.trim());
  return cells;
}

function fromDelimited(text: string): { format: string; records: Cells[] } {
  const [head = '', ...lines] = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  const separator = head.includes('\t') ? '\t' : head.includes(';') && !head.includes(',') ? ';' : ',';
  const names = split(head, separator);
  const records = lines.map((line, i) => {
    const cells = split(line, separator);
    if (cells.length !== names.length) throw new Rejected(`row ${i + 1}: expected ${names.length} values`);
    return Object.fromEntries(names.map((name, j) => [name, cells[j]]));
  });
  return { format: separator === '\t' ? 'TSV' : 'CSV', records };
}

function fromJson(text: string): { format: string; records: Cells[] } {
  let data: any;
  let format = 'JSON';
  try {
    data = JSON.parse(text);
  } catch {
    try {
      data = text.split(/\r?\n/).filter((line) => line.trim() !== '').map((line) => JSON.parse(line));
      format = 'newline-delimited JSON';
    } catch {
      throw new Rejected('the file is not valid JSON');
    }
  }
  if (data?._embedded?.records) [data, format] = [data._embedded.records, 'Horizon page'];
  if (data?.result) [data, format] = [data.result, 'Stellar RPC response'];
  const list = Array.isArray(data) ? data : (data?.ledgers ?? data?.transactions ?? data?.records);
  if (!Array.isArray(list)) throw new Rejected('no list of rows found in the JSON');
  if (!list.every((entry) => typeof entry === 'object' && entry !== null)) {
    throw new Rejected('every row must be an object');
  }
  return { format, records: list };
}

export function parseExport(text: string): Parsed {
  if (text.length > MAX_EXPORT_BYTES) throw new Rejected('the file is larger than 4 MB');
  const body = text.replace(/^\uFEFF/, '').trim();
  const { format, records } = body.startsWith('{') || body.startsWith('[') ? fromJson(body) : fromDelimited(body);
  const first = records[0];
  if (!first) throw new Rejected('the file has no rows');

  const isTransactions =
    pick(first, 'transaction_hash', 'tx_hash', 'txHash', 'source_account', 'envelope_xdr', 'envelopeXdr') !==
      undefined || (pick(first, 'sequence', 'ledger_sequence') === undefined && pick(first, 'ledger') !== undefined);

  if (isTransactions) {
    const rows = records.map((cells, i): TxRow => {
      const row: TxRow = { hash: hex64(pick(cells, 'transaction_hash', 'tx_hash', 'txHash', 'hash'), `row ${i + 1}: transaction hash`) };
      const ledger = pick(cells, 'ledger', 'ledger_sequence', 'ledger_seq');
      if (ledger !== undefined) row.ledger = whole(ledger, `row ${i + 1}: ledger`);
      return row;
    });
    return { kind: 'transactions', format, rows };
  }

  const seen = new Set<number>();
  const rows = records.map((cells, i): LedgerRow => {
    const label = `row ${i + 1}`;
    const sequence = whole(pick(cells, 'sequence', 'ledger_sequence', 'ledger_seq', 'ledger'), `${label}: ledger sequence`);
    if (seen.has(sequence)) throw new Rejected(`${label}: ledger ${sequence} appears twice`);
    seen.add(sequence);
    const row: LedgerRow = { sequence };
    const id = pick(cells, 'hash', 'ledger_hash');
    const closedAt = pick(cells, 'closed_at', 'closedAt', 'ledgerCloseTime', 'close_time');
    const successful = pick(cells, 'successful_transaction_count', 'tx_success_count');
    if (id !== undefined) row.hash = hex64(id, `${label}: ledger hash`);
    if (closedAt !== undefined) row.closedAt = time(closedAt, `${label}: close time`);
    if (successful !== undefined) row.successful = whole(successful, `${label}: successful transaction count`);
    return row;
  });
  return { kind: 'ledgers', format, rows };
}

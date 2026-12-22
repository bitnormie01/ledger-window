/**
 * One check of one export against one ledger range. Rows and ledgers are compared
 * only after the ledgers have been verified from their bytes.
 */
import { Unverified, checkEnvelope, readChain, readResults, type Header } from './chain.js';
import { Rejected, parseExport, type LedgerRow, type Parsed, type TxRow } from './export.js';
import type { Source } from './source.js';

export const MAX_LEDGERS = 2000;
/** Transaction exports need every ledger's transaction list, which costs a request or more each. */
export const MAX_TX_LEDGERS = 60;
/** For ledger exports, how many missing ledgers have their contents read. */
export const MAX_DETAILED = 30;
const PARALLEL = 6;

export interface Request {
  exportText: string;
  from?: number;
  to?: number;
  /** A transaction you care about. */
  txHash?: string;
}

export interface Tx {
  hash: string;
  successful: boolean;
}

export interface LedgerState {
  sequence: number;
  hash: string;
  closedAt: string;
  state: 'present' | 'missing' | 'wrong';
  /** Proven transactions of this ledger, when they were read. */
  transactions?: number;
  successful?: number;
  /** Proven transactions the export left out. */
  absent?: Tx[];
  problems: string[];
}

export interface Report {
  status: 'complete' | 'incomplete' | 'rejected' | 'not-verified';
  reason?: string;
  kind?: Parsed['kind'];
  format?: string;
  rows?: number;
  from?: number;
  to?: number;
  /** True when the range came from the file itself, so rows lost at either end cannot be seen. */
  rangeFromFile?: boolean;
  ledgers: LedgerState[];
  missingLedgers: number[];
  missingTransactions: number;
  transaction?:
    | { status: 'verified'; hash: string; ledger: number; successful: boolean; sourceAccount: string; inExport: boolean | null }
    | { status: 'not-verified'; hash: string; reason: string };
  checks: string[];
}

async function inBatches<T>(items: number[], task: (item: number) => Promise<T>): Promise<Map<number, T>> {
  const out = new Map<number, T>();
  for (let i = 0; i < items.length; i += PARALLEL) {
    const batch = items.slice(i, i + PARALLEL);
    const done = await Promise.all(batch.map(task));
    batch.forEach((item, j) => out.set(item, done[j]!));
  }
  return out;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

function chooseRange(parsed: Parsed, request: Request) {
  const numbers =
    parsed.kind === 'ledgers'
      ? parsed.rows.map((row) => row.sequence)
      : parsed.rows.flatMap((row) => (row.ledger === undefined ? [] : [row.ledger]));
  if ((request.from === undefined || request.to === undefined) && numbers.length === 0) {
    throw new Rejected('the file has no ledger numbers, so give the first and last ledger you meant to export');
  }
  const from = request.from ?? numbers.reduce((a, b) => Math.min(a, b));
  const to = request.to ?? numbers.reduce((a, b) => Math.max(a, b));
  if (![from, to].every((n) => Number.isSafeInteger(n) && n >= 2) || to < from) {
    throw new Rejected('the ledger range is not valid');
  }
  const limit = parsed.kind === 'ledgers' ? MAX_LEDGERS : MAX_TX_LEDGERS;
  if (to - from + 1 > limit) {
    throw new Rejected(`the range is ${to - from + 1} ledgers; the limit for a ${parsed.kind} export is ${limit}`);
  }
  const outside = numbers.find((n) => n < from || n > to);
  if (outside !== undefined) throw new Rejected(`the file has a row for ledger ${outside}, outside ${from} to ${to}`);
  return { from, to, rangeFromFile: request.from === undefined || request.to === undefined };
}

function ledgerProblems(row: LedgerRow, header: Header, successful: number | undefined): string[] {
  const problems: string[] = [];
  if (row.hash !== undefined && row.hash !== header.hash) problems.push('hash differs from the real ledger');
  if (row.closedAt !== undefined && row.closedAt !== header.closedAt) problems.push('close time differs from the real ledger');
  if (row.successful !== undefined && successful !== undefined && row.successful !== successful) {
    problems.push(`says ${row.successful} successful transactions, the ledger has ${successful}`);
  }
  return problems;
}

export async function check(request: Request, source: Source): Promise<Report> {
  const report: Report = { status: 'not-verified', ledgers: [], missingLedgers: [], missingTransactions: 0, checks: [] };
  try {
    const parsed = parseExport(request.exportText);
    Object.assign(report, { kind: parsed.kind, format: parsed.format, rows: parsed.rows.length });
    const { from, to, rangeFromFile } = chooseRange(parsed, request);
    Object.assign(report, { from, to, rangeFromFile });

    const headers = readChain(await source.headers(from, to), from, to);
    report.checks.push(
      headers.length === 1
        ? 'The ledger header hashes to its ledger ID'
        : `${headers.length} ledger headers hash to their ledger IDs, and each names the one before it`,
    );

    const proven = new Map<number, Map<string, boolean>>();
    const read = async (sequences: number[]) => {
      const got = await inBatches(sequences.filter((s) => !proven.has(s)), async (s) =>
        readResults(headers[s - from]!, await source.results(s)),
      );
      got.forEach((results, sequence) => proven.set(sequence, results));
    };

    const rows = new Map<number, LedgerRow>();
    const listed = new Map<string, TxRow>();
    if (parsed.kind === 'ledgers') {
      for (const row of parsed.rows) rows.set(row.sequence, row);
      const missing = range(from, to).filter((s) => !rows.has(s));
      // Contents of the missing ledgers, and of rows whose count can be checked, up to the request budget.
      const counted = parsed.rows.filter((row) => row.successful !== undefined).map((row) => row.sequence);
      await read([...missing.slice(0, MAX_DETAILED), ...counted.slice(0, MAX_DETAILED)]);
    } else {
      for (const row of parsed.rows) listed.set(row.hash, row);
      await read(range(from, to));
    }

    report.ledgers = headers.map((header) => {
      const results = proven.get(header.sequence);
      const successful = results && [...results.values()].filter(Boolean).length;
      const ledger: LedgerState = {
        sequence: header.sequence,
        hash: header.hash,
        closedAt: header.closedAt,
        state: 'present',
        problems: [],
        ...(results && { transactions: results.size, successful: successful! }),
      };
      if (parsed.kind === 'ledgers') {
        const row = rows.get(header.sequence);
        if (!row) {
          ledger.state = 'missing';
          report.missingLedgers.push(header.sequence);
        } else ledger.problems = ledgerProblems(row, header, successful);
      } else {
        const absent = [...results!].filter(([hash]) => !listed.has(hash));
        if (absent.length > 0) {
          ledger.state = 'missing';
          ledger.absent = absent.map(([hash, ok]) => ({ hash, successful: ok }));
          report.missingTransactions += absent.length;
          if (absent.length === results!.size) report.missingLedgers.push(header.sequence);
        }
      }
      if (ledger.problems.length > 0) ledger.state = 'wrong';
      return ledger;
    });

    if (parsed.kind === 'transactions') {
      for (const row of listed.values()) {
        const holder = report.ledgers.find((l) => proven.get(l.sequence)!.has(row.hash));
        if (!holder) throw new Rejected(`transaction ${row.hash.slice(0, 12)}… is not in ledgers ${from} to ${to}`);
        if (row.ledger !== undefined && row.ledger !== holder.sequence) {
          throw new Rejected(`transaction ${row.hash.slice(0, 12)}… is in ledger ${holder.sequence}, not ${row.ledger}`);
        }
      }
      report.checks.push("Each ledger's full transaction list hashes to the value inside its header");
    } else if (proven.size > 0) {
      report.checks.push(`Transaction lists of ${proven.size} ledgers hash to the values inside their headers`);
    }

    const bad = report.ledgers.some((ledger) => ledger.state !== 'present');
    report.status = bad ? 'incomplete' : 'complete';

    if (request.txHash) {
      const hash = request.txHash.trim().toLowerCase();
      try {
        if (!/^[0-9a-f]{64}$/.test(hash)) throw new Unverified('a transaction hash is 64 hex characters');
        const record = await source.transaction(hash);
        const inRange = record.ledger >= from && record.ledger <= to;
        const header = inRange
          ? headers[record.ledger - from]!
          : readChain(await source.headers(record.ledger, record.ledger), record.ledger, record.ledger)[0]!;
        const results = proven.get(record.ledger) ?? readResults(header, await source.results(record.ledger));
        const successful = results.get(hash);
        if (successful === undefined) throw new Unverified(`it is not in ledger ${record.ledger}`);
        const { sourceAccount } = checkEnvelope(hash, record.envelopeXdr);
        const inExport = !inRange ? false : parsed.kind === 'ledgers' ? rows.has(record.ledger) : listed.has(hash);
        report.transaction = { status: 'verified', hash, ledger: record.ledger, successful, sourceAccount, inExport };
        report.checks.push(
          `The transaction envelope hashes to its ID, and ledger ${record.ledger} records it as ${successful ? 'successful' : 'failed'}`,
        );
      } catch (error) {
        if (!(error instanceof Unverified)) throw error;
        report.transaction = { status: 'not-verified', hash, reason: error.message };
      }
    }
  } catch (error) {
    if (!(error instanceof Unverified || error instanceof Rejected)) throw error;
    report.status = error instanceof Rejected ? 'rejected' : 'not-verified';
    report.reason = error.message;
    report.ledgers = [];
    report.missingLedgers = [];
    report.missingTransactions = 0;
  }
  return report;
}

/** The one-line answer, shared by the page and the command line. */
export function headline(report: Report): string {
  if (report.status === 'rejected') return `File rejected: ${report.reason}`;
  if (report.status === 'not-verified') return `Not verified: ${report.reason}`;
  const total = report.ledgers.length;
  const wrong = report.ledgers.filter((l) => l.state === 'wrong').length;
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (report.status === 'complete') {
    return report.kind === 'ledgers'
      ? `Complete: a matching row for each of ${count(total, 'ledger')}`
      : `Complete: every transaction of ${count(total, 'ledger')} is listed`;
  }
  if (report.kind === 'transactions') {
    const short = report.ledgers.filter((l) => l.state === 'missing').length;
    return `Incomplete: ${count(report.missingTransactions, 'transaction')} left out of ${count(short, 'ledger')}`;
  }
  const parts = [`${report.missingLedgers.length} of ${count(total, 'ledger')} missing`];
  if (wrong) parts.push(`${count(wrong, 'row')} wrong`);
  return `Incomplete: ${parts.join(', ')}`;
}

export function transactionLine(report: Report): string {
  const tx = report.transaction;
  if (!tx) return '';
  if (tx.status === 'not-verified') return `Your transaction: not verified: ${tx.reason}`;
  const outcome = tx.successful ? 'succeeded' : 'FAILED';
  const where = tx.inExport ? 'and your export has it' : 'and your export does NOT have it';
  return `Your transaction ${outcome} in ledger ${tx.ledger}, ${where}`;
}

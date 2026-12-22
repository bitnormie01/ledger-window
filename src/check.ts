/**
 * One check of one export. It answers two separate questions and never lets one
 * answer stand in for the other: which ledger rows are missing from the file,
 * and which ledger the expected transaction is in.
 */
import { NETWORK, Unverified, readWindow, verifyReceipt, type Ledger } from './chain.js';
import type { Evidence } from './evidence.js';
import { Rejected, compare, parseExport, type Row } from './export.js';
import { horizon, type Fetch } from './horizon.js';

export type Mode = 'live' | 'replay';

export interface Report {
  mode: Mode;
  checkedAt: string;
  capturedAt: string;
  network: string;
  txHash: string;
  /** The real ledgers, or why they could not be established. */
  ledgers: { sequence: number; hash: string; closedAt: string; successful: number }[];
  coverage:
    | { status: 'complete' | 'missing'; present: number[]; missing: number[] }
    | { status: 'rejected' | 'not-verified'; reason: string };
  receipt:
    | { status: 'verified'; ledger: number; sourceAccount: string; inMissingLedger: boolean | null }
    | { status: 'not-verified'; reason: string };
  /** The checks that actually passed, in the order they ran. */
  checks: string[];
}

export interface Options {
  mode: Mode;
  fetchImpl?: Fetch;
  timeoutMs?: number;
}

const reason = (error: unknown): string => {
  if (error instanceof Unverified || error instanceof Rejected) return error.message;
  throw error;
};

export async function check(exportText: string, evidence: Evidence, options: Options): Promise<Report> {
  const report: Report = {
    mode: options.mode,
    checkedAt: new Date().toISOString(),
    capturedAt: evidence.capturedAt,
    network: NETWORK,
    txHash: evidence.txHash,
    ledgers: [],
    coverage: { status: 'not-verified', reason: 'the real ledgers were not established' },
    receipt: { status: 'not-verified', reason: 'the real ledgers were not established' },
    checks: [],
  };

  let rows: Row[] | undefined;
  try {
    rows = parseExport(exportText);
  } catch (error) {
    report.coverage = { status: 'rejected', reason: reason(error) };
  }

  let ledgers: Ledger[];
  let envelopeXdr = evidence.envelopeXdr;
  let claimed: { ledger: number; successful: boolean } | undefined;
  let receiptProblem: string | undefined;
  try {
    ledgers = readWindow(evidence.ledgers);
    if (options.mode === 'live') {
      const client = horizon(options.fetchImpl, options.timeoutMs);
      await client.assertTestnet();
      const proofs = await Promise.all(ledgers.map((ledger) => client.ledger(ledger.sequence)));
      const live = readWindow(proofs);
      const changed = live.find((ledger, i) => ledger.hash !== ledgers[i]!.hash);
      if (changed) {
        throw new Unverified(`Testnet's ledger ${changed.sequence} differs from the saved one (network reset?)`);
      }
      ledgers = live;
      try {
        const record = await client.transaction(evidence.txHash);
        envelopeXdr = record.envelopeXdr;
        claimed = record;
      } catch (error) {
        receiptProblem = reason(error);
      }
    }
  } catch (error) {
    const why = reason(error);
    if (report.coverage.status !== 'rejected') report.coverage = { status: 'not-verified', reason: why };
    report.receipt = { status: 'not-verified', reason: why };
    return report;
  }

  report.ledgers = ledgers.map(({ sequence, hash, closedAt, successful }) => ({
    sequence,
    hash,
    closedAt,
    successful,
  }));
  report.checks.push(
    'Five ledger headers hash to their ledger IDs and chain to each other',
    "Each ledger's transaction results hash to the value inside its header",
  );
  if (options.mode === 'live') report.checks.push('Ledger IDs read from Testnet just now match the saved evidence');

  if (rows) {
    try {
      const coverage = compare(rows, ledgers);
      report.coverage = { status: coverage.missing.length === 0 ? 'complete' : 'missing', ...coverage };
      report.checks.push('Every row in your file matches its real ledger');
    } catch (error) {
      report.coverage = { status: 'rejected', reason: reason(error) };
    }
  }

  try {
    if (receiptProblem) throw new Unverified(receiptProblem);
    const receipt = verifyReceipt(ledgers, evidence.txHash, envelopeXdr, evidence.expected);
    if (claimed && (claimed.ledger !== receipt.ledger || !claimed.successful)) {
      throw new Unverified('Testnet Horizon contradicts itself about this transaction');
    }
    const missing = 'missing' in report.coverage ? report.coverage.missing.includes(receipt.ledger) : null;
    report.receipt = {
      status: 'verified',
      ledger: receipt.ledger,
      sourceAccount: receipt.sourceAccount,
      inMissingLedger: missing,
    };
    report.checks.push(
      'The transaction envelope hashes to the expected transaction ID',
      `That ID has a successful result inside ledger ${receipt.ledger}`,
    );
    if (evidence.expected) report.checks.push('Its one operation is the expected ManageData marker, from the expected account');
  } catch (error) {
    report.receipt = { status: 'not-verified', reason: reason(error) };
  }
  return report;
}

/**
 * Saved evidence: the raw public bytes behind one transaction and its five
 * ledgers, captured once. It is what replay mode reads, and it names what live
 * mode must find again. The app never writes to it.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NETWORK, Unverified, type LedgerProof, type MarkerExpectation } from './chain.js';

export const FORMAT = 'ledger-window/evidence@1';

export interface Evidence {
  format: typeof FORMAT;
  network: string;
  capturedAt: string;
  txHash: string;
  /** What the transaction should contain, for a marker; null for any other transaction. */
  expected: MarkerExpectation | null;
  envelopeXdr: string;
  ledgers: LedgerProof[];
}

export function parseEvidence(text: string): Evidence {
  let data: Partial<Evidence>;
  try {
    data = JSON.parse(text) as Partial<Evidence>;
  } catch {
    throw new Unverified('the evidence file is not valid JSON');
  }
  const { format, network, capturedAt, txHash, expected, envelopeXdr, ledgers } = data ?? {};
  const isText = (value: unknown) => typeof value === 'string' && value.length > 0;
  const shaped =
    format === FORMAT &&
    network === NETWORK &&
    isText(capturedAt) &&
    typeof txHash === 'string' &&
    /^[0-9a-f]{64}$/.test(txHash) &&
    isText(envelopeXdr) &&
    (expected === null || [expected?.sourceAccount, expected?.name, expected?.value].every(isText)) &&
    Array.isArray(ledgers) &&
    ledgers.every(
      (l) =>
        isText(l?.headerXdr) &&
        Array.isArray(l.results) &&
        l.results.every((pair) => Array.isArray(pair) && pair.length === 2 && pair.every(isText)),
    );
  if (!shaped) throw new Unverified('the evidence file is not a Testnet Ledger Window evidence file');
  return data as Evidence;
}

export async function loadEvidence(sampleDir: string): Promise<Evidence> {
  const text = await readFile(join(sampleDir, 'evidence.json'), 'utf8').catch(() => {
    throw new Unverified(`no evidence.json in ${sampleDir}`);
  });
  return parseEvidence(text);
}

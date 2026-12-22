/**
 * Pure verification of public ledger data. Nothing here touches the network.
 *
 * A Stellar ledger's ID is the SHA-256 of its header, and the header holds the
 * SHA-256 of every transaction result in that ledger. So given only a ledger ID,
 * "this transaction succeeded in this ledger" can be recomputed, not just
 * believed.
 */
import { createHash } from 'node:crypto';
import { Networks, TransactionBuilder, xdr } from '@stellar/stellar-sdk';

export const NETWORK = Networks.TESTNET;
export const WINDOW = 5;

/** One ledger as raw public bytes: its header, and every [transaction hash, result] in apply order. */
export interface LedgerProof {
  headerXdr: string;
  results: [hash: string, resultXdr: string][];
}

/** A ledger whose every field was derived from bytes that hash to its ID. */
export interface Ledger {
  sequence: number;
  hash: string;
  previousHash: string;
  closedAt: string;
  successful: number;
  results: Map<string, boolean>;
}

export interface MarkerExpectation {
  sourceAccount: string;
  name: string;
  value: string;
}

export interface Receipt {
  txHash: string;
  ledger: number;
  sourceAccount: string;
}

/** Evidence that does not add up. The message is shown to the user as the reason. */
export class Unverified extends Error {}

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex');

function decode<T>(what: string, read: () => T): T {
  try {
    return read();
  } catch {
    throw new Unverified(`${what} is malformed`);
  }
}

export function readLedger(proof: LedgerProof): Ledger {
  const bytes = Buffer.from(proof.headerXdr, 'base64');
  const header = decode('a ledger header', () => xdr.LedgerHeader.fromXDR(bytes));
  const sequence = header.ledgerSeq;

  const results = new Map<string, boolean>();
  const pairs = proof.results.map(([txHash, resultXdr]) => {
    if (!/^[0-9a-f]{64}$/.test(txHash)) throw new Unverified(`ledger ${sequence} lists a malformed transaction hash`);
    const result = decode(`a transaction result in ledger ${sequence}`, () =>
      xdr.TransactionResult.fromXDR(resultXdr, 'base64'),
    );
    const type: string = result.result.type;
    results.set(txHash, type === 'txSuccess' || type === 'txFeeBumpInnerSuccess');
    return new xdr.TransactionResultPair({ transactionHash: new xdr.Hash(Buffer.from(txHash, 'hex')), result });
  });
  const resultSet = new xdr.TransactionResultSet({ results: pairs });
  if (sha256(resultSet.toXDR()) !== hex(header.txSetResultHash.value)) {
    throw new Unverified(`the transaction results given for ledger ${sequence} do not match its header`);
  }

  return {
    sequence,
    hash: sha256(bytes),
    previousHash: hex(header.previousLedgerHash.value),
    closedAt: new Date(Number(header.scpValue.closeTime) * 1000).toISOString().replace('.000Z', 'Z'),
    successful: [...results.values()].filter(Boolean).length,
    results,
  };
}

/** Five consecutive ledgers, each naming the hash of the one before it. */
export function readWindow(proofs: LedgerProof[]): Ledger[] {
  if (proofs.length !== WINDOW) throw new Unverified(`expected ${WINDOW} ledger headers, got ${proofs.length}`);
  const ledgers = proofs.map(readLedger);
  for (let i = 1; i < ledgers.length; i++) {
    const before = ledgers[i - 1]!;
    const here = ledgers[i]!;
    if (here.sequence !== before.sequence + 1 || here.previousHash !== before.hash) {
      throw new Unverified(`ledger ${here.sequence} does not follow ledger ${before.sequence}`);
    }
  }
  return ledgers;
}

/**
 * Prove the transaction is this exact envelope, that it succeeded, and which of
 * the verified ledgers holds it. There is one path: every check runs whatever
 * any server said about the transaction, and anything short of all of them throws.
 */
export function verifyReceipt(
  ledgers: Ledger[],
  txHash: string,
  envelopeXdr: string,
  expected: MarkerExpectation | null,
): Receipt {
  const tx = decode('the transaction envelope', () => TransactionBuilder.fromXDR(envelopeXdr, NETWORK));
  if (hex(tx.hash()) !== txHash) throw new Unverified('the transaction envelope does not hash to the expected ID');

  const holders = ledgers.filter((ledger) => ledger.results.has(txHash));
  const holder = holders[0];
  if (!holder) throw new Unverified('the transaction is not in any of the five ledgers');
  if (holders.length > 1) throw new Unverified('the transaction appears in more than one ledger');
  if (holder.results.get(txHash) !== true) {
    throw new Unverified(`the transaction failed in ledger ${holder.sequence}`);
  }

  if ('innerTransaction' in tx) {
    if (expected) throw new Unverified('the marker must be a plain transaction, not a fee bump');
    return { txHash, ledger: holder.sequence, sourceAccount: tx.innerTransaction.source };
  }
  if (expected) {
    const op = tx.operations[0];
    if (tx.operations.length !== 1 || op?.type !== 'manageData') {
      throw new Unverified('the marker must be exactly one ManageData operation');
    }
    if (tx.source !== expected.sourceAccount || (op.source !== undefined && op.source !== expected.sourceAccount)) {
      throw new Unverified('the marker was sent by a different account');
    }
    if (op.name !== expected.name || Buffer.from(op.value ?? []).toString('utf8') !== expected.value) {
      throw new Unverified('the ManageData name or value is not the expected marker');
    }
  }
  return { txHash, ledger: holder.sequence, sourceAccount: tx.source };
}

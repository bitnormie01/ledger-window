/**
 * Pure verification of public ledger data. Nothing here touches the network, and
 * the same code runs in Node and in the browser.
 *
 * A Stellar ledger's ID is the SHA-256 of its header. The header names the ID of
 * the ledger before it and holds the SHA-256 of every transaction result in the
 * ledger. So "these ledgers follow each other" and "these are all the
 * transactions in this ledger" can be recomputed instead of believed.
 */
import { Networks, TransactionBuilder, hash, xdr } from '@stellar/stellar-sdk';

export const NETWORK = Networks.TESTNET;

/** [transaction hash, TransactionResult XDR], in apply order. */
export type ResultPair = [hash: string, resultXdr: string];

export interface Header {
  sequence: number;
  hash: string;
  previousHash: string;
  closedAt: string;
  resultsHash: string;
}

/** Data that does not add up. The message is shown to the user as the reason. */
export class Unverified extends Error {}

export const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (pair) => parseInt(pair, 16));
const sha256 = (bytes: Uint8Array): string => toHex(hash(bytes as Parameters<typeof hash>[0]));

function decode<T>(what: string, read: () => T): T {
  try {
    return read();
  } catch {
    throw new Unverified(`${what} is malformed`);
  }
}

export function readHeader(headerXdr: string): Header {
  const bytes = decode('a ledger header', () => Uint8Array.from(atob(headerXdr), (c) => c.charCodeAt(0)));
  const header = decode('a ledger header', () => xdr.LedgerHeader.fromXDR(headerXdr, 'base64'));
  return {
    sequence: header.ledgerSeq,
    hash: sha256(bytes),
    previousHash: toHex(header.previousLedgerHash.value),
    closedAt: new Date(Number(header.scpValue.closeTime) * 1000).toISOString().replace('.000Z', 'Z'),
    resultsHash: toHex(header.txSetResultHash.value),
  };
}

/** Consecutive headers from `from` to `to`, each naming the hash of the one before it. */
export function readChain(headerXdrs: string[], from: number, to: number): Header[] {
  if (headerXdrs.length !== to - from + 1) {
    throw new Unverified(`expected ${to - from + 1} ledger headers, got ${headerXdrs.length}`);
  }
  const headers = headerXdrs.map(readHeader);
  headers.forEach((here, i) => {
    const before = headers[i - 1];
    if (here.sequence !== from + i || (before && here.previousHash !== before.hash)) {
      throw new Unverified(`ledger ${here.sequence} does not follow the ledger before it`);
    }
  });
  return headers;
}

/** Every transaction of one ledger, with whether it succeeded, proven against its header. */
export function readResults(header: Header, pairs: ResultPair[]): Map<string, boolean> {
  const results = new Map<string, boolean>();
  const encoded = pairs.map(([txHash, resultXdr]) => {
    if (!/^[0-9a-f]{64}$/.test(txHash)) {
      throw new Unverified(`ledger ${header.sequence} lists a malformed transaction hash`);
    }
    const result = decode(`a transaction result in ledger ${header.sequence}`, () =>
      xdr.TransactionResult.fromXDR(resultXdr, 'base64'),
    );
    const type: string = result.result.type;
    results.set(txHash, type === 'txSuccess' || type === 'txFeeBumpInnerSuccess');
    const transactionHash = new xdr.Hash(fromHex(txHash) as never);
    return new xdr.TransactionResultPair({ transactionHash, result });
  });
  if (sha256(new xdr.TransactionResultSet({ results: encoded }).toXDR()) !== header.resultsHash) {
    throw new Unverified(`the transaction results given for ledger ${header.sequence} do not match its header`);
  }
  return results;
}

/** The envelope really is the transaction with this ID. */
export function checkEnvelope(txHash: string, envelopeXdr: string): { sourceAccount: string } {
  const tx = decode('the transaction envelope', () => TransactionBuilder.fromXDR(envelopeXdr, NETWORK));
  if (toHex(tx.hash()) !== txHash) throw new Unverified('the transaction envelope does not hash to its ID');
  return { sourceAccount: 'innerTransaction' in tx ? tx.innerTransaction.source : tx.source };
}

/**
 * Shared test data: the committed Testnet sample, rebuilt chains for cases the
 * real ledgers cannot show, and a stand-in Horizon that serves either.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { xdr } from '@stellar/stellar-sdk';
import { NETWORK, readWindow, type LedgerProof } from '../src/chain.js';
import { parseEvidence, type Evidence } from '../src/evidence.js';
import type { Fetch } from '../src/horizon.js';

export const SAMPLE_DIR = fileURLToPath(new URL('../../sample', import.meta.url));
const read = (name: string) => readFileSync(`${SAMPLE_DIR}/${name}`, 'utf8');

export const INTACT = read('intact.json');
export const OMITTED = read('omitted.json');
export const OMITTED_CSV = read('omitted.csv');

/** A fresh copy each time, so a test can damage it freely. */
export const sample = (): Evidence => parseEvidence(read('evidence.json'));

export const LEDGERS = readWindow(sample().ledgers);
export const MARKED = LEDGERS.find((ledger) => ledger.results.has(sample().txHash))!;

export const rows = (text = INTACT) => JSON.parse(text).ledgers as Record<string, unknown>[];
export const exportOf = (list: unknown[], network: string = NETWORK) => JSON.stringify({ network, ledgers: list });

/**
 * Replace one ledger's results and re-seal the chain from there, giving a window
 * that is internally consistent but is not Testnet's.
 */
export function rebuild(proofs: LedgerProof[], index: number, results: LedgerProof['results']): LedgerProof[] {
  const sha = (bytes: Uint8Array) => new xdr.Hash(createHash('sha256').update(bytes).digest());
  let previous: InstanceType<typeof xdr.Hash> | undefined;
  return proofs.map((proof, i) => {
    const header = xdr.LedgerHeader.fromXDR(proof.headerXdr, 'base64');
    if (i === index) {
      const set = new xdr.TransactionResultSet({
        results: results.map(
          ([hash, resultXdr]) =>
            new xdr.TransactionResultPair({
              transactionHash: new xdr.Hash(Buffer.from(hash, 'hex')),
              result: xdr.TransactionResult.fromXDR(resultXdr, 'base64'),
            }),
        ),
      });
      Object.assign(header, { txSetResultHash: sha(set.toXDR()) });
    }
    if (previous) Object.assign(header, { previousLedgerHash: previous });
    const bytes = header.toXDR();
    previous = sha(bytes);
    return { headerXdr: Buffer.from(bytes).toString('base64'), results: i === index ? results : proof.results };
  });
}

type Override = (path: string) => Response | Promise<Response> | undefined;

/** Answers the same requests Horizon would, from a saved evidence object. */
export function fakeHorizon(evidence: Evidence = sample(), override?: Override): Fetch {
  const ledgers = readWindow(evidence.ledgers);
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  return async (input) => {
    const url = new URL(String(input));
    const path = url.pathname;
    const special = override?.(path);
    if (special) return special;
    if (path === '/') return reply({ network_passphrase: NETWORK });
    if (path === `/transactions/${evidence.txHash}`) {
      const ledger = ledgers.find((l) => l.results.has(evidence.txHash))?.sequence;
      return reply({ envelope_xdr: evidence.envelopeXdr, ledger, successful: true });
    }
    const match = /^\/ledgers\/(\d+)(\/transactions)?$/.exec(path);
    const index = ledgers.findIndex((l) => l.sequence === Number(match?.[1]));
    if (index < 0) return reply({}, 404);
    const proof = evidence.ledgers[index]!;
    if (!match![2]) return reply({ header_xdr: proof.headerXdr });
    const from = Number(url.searchParams.get('cursor') || 0);
    const size = Number(url.searchParams.get('limit'));
    const records = proof.results
      .slice(from, from + size)
      .map(([hash, result_xdr], i) => ({ hash, result_xdr, paging_token: String(from + i + 1) }));
    return reply({ _embedded: { records } });
  };
}

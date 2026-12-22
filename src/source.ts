/**
 * Where the real ledgers come from: live Testnet Horizon, or a proof bundle saved
 * from an earlier live check. Both give the same raw bytes, and both are checked
 * by the same code, so neither is trusted to say what the bytes mean.
 */
import { NETWORK, Unverified, type ResultPair } from './chain.js';

export const HORIZON = 'https://horizon-testnet.stellar.org';
export const FORMAT = 'ledger-window/proof@2';
const PAGE = 200;
const MAX_PAGES = 10;

export type Fetch = typeof fetch;

export interface TransactionRecord {
  envelopeXdr: string;
  ledger: number;
}

export interface Source {
  headers(from: number, to: number): Promise<string[]>;
  results(sequence: number): Promise<ResultPair[]>;
  transaction(txHash: string): Promise<TransactionRecord>;
}

/** Everything one check read: enough to run it again with no network. */
export interface Proof {
  format: typeof FORMAT;
  network: string;
  capturedAt: string;
  headers: Record<string, string>;
  results: Record<string, ResultPair[]>;
  transactions: Record<string, TransactionRecord>;
}

export class NotFound extends Unverified {}

/** One fixed origin, no redirects, a deadline on every call. */
export function horizonSource(fetchImpl: Fetch = (...args) => fetch(...args), timeoutMs = 30_000): Source {
  let testnet: Promise<void> | undefined;

  async function get(path: string): Promise<Record<string, any>> {
    const signal = AbortSignal.timeout(timeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(HORIZON + path, { redirect: 'error', signal });
    } catch {
      throw new Unverified(signal.aborted ? 'Testnet Horizon timed out' : 'Testnet Horizon could not be reached');
    }
    if (response.status === 404 || response.status === 410) {
      throw new NotFound('Testnet Horizon does not have this record (not closed yet, reset, or out of retention)');
    }
    if (response.status === 429) throw new Unverified('Testnet Horizon is rate limiting this address; try later');
    const body = (await response.json().catch(() => null)) as Record<string, any> | null;
    if (!response.ok || typeof body !== 'object' || body === null) {
      throw new Unverified(`Testnet Horizon answered with status ${response.status}`);
    }
    return body;
  }

  const assertTestnet = () =>
    (testnet ??= get('/').then((root) => {
      if (root['network_passphrase'] !== NETWORK) throw new Unverified('the server is not on Stellar Testnet');
    }));

  const text = (record: Record<string, any>, field: string): string => {
    const value = record?.[field];
    if (typeof value !== 'string' || value === '') throw new Unverified(`Testnet Horizon sent no ${field}`);
    return value;
  };

  async function records(path: string): Promise<Record<string, any>[]> {
    const list = (await get(path))['_embedded']?.['records'];
    if (!Array.isArray(list)) throw new Unverified('Testnet Horizon sent no record list');
    return list;
  }

  return {
    async headers(from, to) {
      await assertTestnet();
      const headers: string[] = [];
      // A ledger's paging token is its sequence shifted left 32 bits; the cursor is exclusive.
      let cursor = (BigInt(from - 1) << 32n).toString();
      while (headers.length < to - from + 1) {
        const limit = Math.min(PAGE, to - from + 1 - headers.length);
        const page = await records(`/ledgers?order=asc&limit=${limit}&cursor=${cursor}`);
        for (const record of page) headers.push(text(record, 'header_xdr'));
        if (page.length < limit) throw new NotFound(`Testnet Horizon has no ledger ${from + headers.length} yet or any more`);
        cursor = text(page[page.length - 1]!, 'paging_token');
      }
      return headers;
    },

    async results(sequence) {
      await assertTestnet();
      const results: ResultPair[] = [];
      let cursor = '';
      for (let i = 0; i < MAX_PAGES; i++) {
        const page = await records(
          `/ledgers/${sequence}/transactions?include_failed=true&order=asc&limit=${PAGE}&cursor=${cursor}`,
        );
        for (const record of page) results.push([text(record, 'hash'), text(record, 'result_xdr')]);
        if (page.length < PAGE) return results;
        cursor = text(page[page.length - 1]!, 'paging_token');
      }
      throw new Unverified(`ledger ${sequence} has more transactions than this tool reads`);
    },

    async transaction(txHash) {
      await assertTestnet();
      const record = await get(`/transactions/${txHash}`);
      if (typeof record['ledger'] !== 'number') throw new Unverified('Testnet Horizon sent no ledger number');
      return { envelopeXdr: text(record, 'envelope_xdr'), ledger: record['ledger'] };
    },
  };
}

export function emptyProof(capturedAt = new Date().toISOString()): Proof {
  return { format: FORMAT, network: NETWORK, capturedAt, headers: {}, results: {}, transactions: {} };
}

export function parseProof(text: string): Proof {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Unverified('the proof bundle is not valid JSON');
  }
  const object = (value: unknown) => typeof value === 'object' && value !== null;
  if (
    data?.format !== FORMAT ||
    data.network !== NETWORK ||
    typeof data.capturedAt !== 'string' ||
    ![data.headers, data.results, data.transactions].every(object)
  ) {
    throw new Unverified('this is not a Testnet Ledger Window proof bundle');
  }
  return data as Proof;
}

export function proofSource(proof: Proof): Source {
  const need = <T>(value: T | undefined, what: string): T => {
    if (value === undefined) throw new Unverified(`the proof bundle does not contain ${what}`);
    return value;
  };
  return {
    async headers(from, to) {
      return Array.from({ length: to - from + 1 }, (_, i) => need(proof.headers[from + i], `ledger ${from + i}`));
    },
    async results(sequence) {
      return need(proof.results[sequence], `the transactions of ledger ${sequence}`);
    },
    async transaction(txHash) {
      return need(proof.transactions[txHash], 'that transaction');
    },
  };
}

/** Wrap a source so that all it returns is kept in `into`. */
export function recording(source: Source, into: Proof): Source {
  return {
    async headers(from, to) {
      const headers = await source.headers(from, to);
      headers.forEach((header, i) => (into.headers[from + i] = header));
      return headers;
    },
    async results(sequence) {
      return (into.results[sequence] = await source.results(sequence));
    },
    async transaction(txHash) {
      return (into.transactions[txHash] = await source.transaction(txHash));
    },
  };
}

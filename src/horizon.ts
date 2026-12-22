/**
 * Bounded client for one fixed origin: the public SDF Testnet Horizon.
 * No user-supplied hosts, no redirects, a deadline on every call.
 */
import { NETWORK, Unverified, type LedgerProof } from './chain.js';

export const HORIZON = 'https://horizon-testnet.stellar.org';
const PAGE = 200;
const MAX_PAGES = 5;

export type Fetch = typeof fetch;

export interface TransactionRecord {
  envelopeXdr: string;
  ledger: number;
  successful: boolean;
}

export class NotFound extends Unverified {}

export function horizon(fetchImpl: Fetch = fetch, timeoutMs = 20_000) {
  const signal = AbortSignal.timeout(timeoutMs);

  async function request(path: string, init: RequestInit = {}): Promise<Record<string, any>> {
    let response: Response;
    try {
      response = await fetchImpl(HORIZON + path, { ...init, redirect: 'error', signal });
    } catch {
      throw new Unverified(signal.aborted ? 'Testnet Horizon timed out' : 'Testnet Horizon could not be reached');
    }
    if (response.status === 404 || response.status === 410) {
      throw new NotFound('Testnet Horizon no longer has, or never had, this record (reset or retention)');
    }
    if (response.status === 429) throw new Unverified('Testnet Horizon is rate limiting this address; try again');
    const body = (await response.json().catch(() => null)) as Record<string, any> | null;
    if (!response.ok || typeof body !== 'object' || body === null) {
      const codes = JSON.stringify(body?.['extras']?.['result_codes'] ?? '');
      throw new Unverified(`Testnet Horizon answered with status ${response.status} ${codes}`.trim());
    }
    return body;
  }

  const text = (record: Record<string, any>, field: string): string => {
    const value = record?.[field];
    if (typeof value !== 'string' || value === '') throw new Unverified(`Testnet Horizon sent no ${field}`);
    return value;
  };

  return {
    request,

    async assertTestnet(): Promise<void> {
      const root = await request('/');
      if (root['network_passphrase'] !== NETWORK) throw new Unverified('the server is not on Stellar Testnet');
    },

    async transaction(txHash: string): Promise<TransactionRecord> {
      const record = await request(`/transactions/${txHash}`);
      if (typeof record['ledger'] !== 'number' || typeof record['successful'] !== 'boolean') {
        throw new Unverified('Testnet Horizon sent an incomplete transaction record');
      }
      return {
        envelopeXdr: text(record, 'envelope_xdr'),
        ledger: record['ledger'],
        successful: record['successful'],
      };
    },

    /** A ledger's header plus every transaction result in it, in apply order. */
    async ledger(sequence: number): Promise<LedgerProof> {
      const header = await request(`/ledgers/${sequence}`);
      const results: LedgerProof['results'] = [];
      let cursor = '';
      for (let page = 0; page < MAX_PAGES; page++) {
        const body = await request(
          `/ledgers/${sequence}/transactions?include_failed=true&order=asc&limit=${PAGE}&cursor=${cursor}`,
        );
        const records = body['_embedded']?.['records'];
        if (!Array.isArray(records)) throw new Unverified(`Testnet Horizon sent no transaction list for ${sequence}`);
        for (const record of records) results.push([text(record, 'hash'), text(record, 'result_xdr')]);
        if (records.length < PAGE) return { headerXdr: text(header, 'header_xdr'), results };
        cursor = encodeURIComponent(text(records[records.length - 1], 'paging_token'));
      }
      throw new Unverified(`ledger ${sequence} has more transactions than this tool reads`);
    },
  };
}

export type Horizon = ReturnType<typeof horizon>;

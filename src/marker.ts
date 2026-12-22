/**
 * `npm run marker`: write your own Testnet transaction to check an export for.
 * The key is generated in memory, funded by Friendbot, used once and discarded.
 */
import { Account, BASE_FEE, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk';
import { NETWORK, Unverified } from './chain.js';
import { HORIZON } from './source.js';

export const MARKER = { name: 'ledger-window:marker', value: 'missing-is-not-zero' };
const FRIENDBOT = 'https://friendbot.stellar.org';

async function call(url: string, init: RequestInit = {}): Promise<Record<string, any>> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Unverified(`${new URL(url).host} answered with status ${response.status}; try again`);
  return (await response.json()) as Record<string, any>;
}

async function submitMarker(): Promise<string> {
  const key = Keypair.random();
  await call(`${FRIENDBOT}?addr=${key.publicKey()}`);
  const account = await call(`${HORIZON}/accounts/${key.publicKey()}`);
  const tx = new TransactionBuilder(new Account(key.publicKey(), String(account['sequence'])), {
    fee: String(Number(BASE_FEE) * 100),
    networkPassphrase: NETWORK,
  })
    .addOperation(Operation.manageData(MARKER))
    .setTimeout(120)
    .build();
  tx.sign(key);
  const sent = await call(`${HORIZON}/transactions`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ tx: tx.toXDR() }).toString(),
  });
  return String(sent['hash']);
}

try {
  console.log('Funding a throwaway Testnet account and writing the marker…');
  const txHash = await submitMarker();
  console.log(`https://stellar.expert/explorer/testnet/tx/${txHash}`);
  console.log(`Paste this into "your transaction" on the page: ${txHash}`);
} catch (error) {
  console.error(error instanceof Unverified ? `Not verified: ${error.message}` : error);
  process.exit(2);
}

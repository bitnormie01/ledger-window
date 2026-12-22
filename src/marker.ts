/**
 * `npm run marker [folder]`: make your own Testnet marker and a sample around it.
 * The key is generated in memory, funded by Friendbot, used once and discarded.
 */
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { Account, BASE_FEE, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk';
import { NETWORK, Unverified } from './chain.js';
import { capture, writeSample } from './capture.js';
import { horizon } from './horizon.js';

export const MARKER = { name: 'ledger-window:marker', value: 'missing-is-not-zero' };
const FRIENDBOT = 'https://friendbot.stellar.org';

async function submitMarker() {
  const client = horizon(fetch, 90_000);
  await client.assertTestnet();
  const key = Keypair.random();

  const funded = await fetch(`${FRIENDBOT}?addr=${key.publicKey()}`, { signal: AbortSignal.timeout(60_000) });
  if (!funded.ok) throw new Unverified(`Friendbot answered with status ${funded.status}; try again shortly`);

  const account = await client.request(`/accounts/${key.publicKey()}`);
  const tx = new TransactionBuilder(new Account(key.publicKey(), String(account['sequence'])), {
    fee: String(Number(BASE_FEE) * 100),
    networkPassphrase: NETWORK,
  })
    .addOperation(Operation.manageData(MARKER))
    .setTimeout(120)
    .build();
  tx.sign(key);

  const sent = await client.request('/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ tx: tx.toXDR() }).toString(),
  });
  return { txHash: String(sent['hash']), sourceAccount: key.publicKey() };
}

const dir = process.argv[2] ?? 'my-sample';
try {
  const taken = await access(join(dir, 'evidence.json')).then(
    () => true,
    () => false,
  );
  if (taken) throw new Unverified(`${dir}/ already holds a sample; choose another folder name`);

  console.log('Funding a throwaway Testnet account and writing the marker…');
  const { txHash, sourceAccount } = await submitMarker();
  console.log(`Transaction ${txHash}`);
  console.log('Waiting for the two ledgers after it, then verifying…');
  const { evidence, ledgers, receipt } = await capture(txHash, { sourceAccount, ...MARKER });
  await writeSample(dir, evidence, ledgers, receipt.ledger);
  console.log(`Verified in ledger ${receipt.ledger}. Sample written to ${dir}/`);
  console.log(`https://stellar.expert/explorer/testnet/tx/${txHash}`);
  console.log(`Open it with:  npm start -- --sample ${dir}`);
} catch (error) {
  console.error(error instanceof Unverified ? `Not verified: ${error.message}` : error);
  process.exit(2);
}

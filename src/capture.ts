/**
 * Read one transaction and the five ledgers around it from Testnet, verify them,
 * and write an evidence file plus the sample exports that go with it.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NETWORK, Unverified, WINDOW, readWindow, verifyReceipt, type Ledger, type MarkerExpectation } from './chain.js';
import { FORMAT, type Evidence } from './evidence.js';
import { toCsv, toJson } from './export.js';
import { NotFound, horizon, type Horizon } from './horizon.js';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The window's last ledgers may not have closed yet just after a submit. */
async function waitForLedger(client: Horizon, sequence: number, attempts = 12) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await client.ledger(sequence);
    } catch (error) {
      if (!(error instanceof NotFound) || attempt >= attempts) throw error;
      await sleep(3000);
    }
  }
}

export async function capture(txHash: string, expected: MarkerExpectation | null) {
  const client = horizon(fetch, 90_000);
  await client.assertTestnet();
  const record = await client.transaction(txHash);
  const first = record.ledger - Math.floor(WINDOW / 2);
  const proofs = [];
  for (let i = 0; i < WINDOW; i++) proofs.push(await waitForLedger(client, first + i));

  const ledgers = readWindow(proofs);
  const receipt = verifyReceipt(ledgers, txHash, record.envelopeXdr, expected);
  if (receipt.ledger !== record.ledger) throw new Unverified('Testnet Horizon contradicts itself about the ledger');

  const evidence: Evidence = {
    format: FORMAT,
    network: NETWORK,
    capturedAt: new Date().toISOString(),
    txHash,
    expected,
    envelopeXdr: record.envelopeXdr,
    ledgers: proofs,
  };
  return { evidence, ledgers, receipt };
}

export async function writeSample(dir: string, evidence: Evidence, ledgers: Ledger[], holder: number) {
  await mkdir(dir, { recursive: true });
  const without = ledgers.filter((ledger) => ledger.sequence !== holder);
  const files = {
    'evidence.json': JSON.stringify(evidence, null, 1) + '\n',
    'intact.json': toJson(ledgers),
    'omitted.json': toJson(without),
    'omitted.csv': toCsv(without),
  };
  // 'wx' refuses to overwrite: an existing sample is never silently replaced.
  for (const [name, body] of Object.entries(files)) await writeFile(join(dir, name), body, { flag: 'wx' });
}

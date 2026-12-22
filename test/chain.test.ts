import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Account, Asset, Keypair, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk';
import { NETWORK, Unverified, readWindow, verifyReceipt } from '../src/chain.js';
import { parseEvidence } from '../src/evidence.js';
import { LEDGERS, MARKED, rebuild, sample } from './fixtures.js';

const { txHash, envelopeXdr, expected, ledgers: proofs } = sample();
const index = LEDGERS.indexOf(MARKED);
const unverified = (run: () => unknown, message: RegExp) =>
  assert.throws(run, (error) => error instanceof Unverified && message.test(error.message));

test('the committed Testnet marker is proven to be in the middle ledger', () => {
  assert.equal(LEDGERS.length, 5);
  assert.equal(index, 2);
  const receipt = verifyReceipt(LEDGERS, txHash, envelopeXdr, expected);
  assert.equal(receipt.ledger, MARKED.sequence);
  assert.equal(receipt.sourceAccount, expected!.sourceAccount);
});

test('a changed header byte breaks the chain', () => {
  const damaged = sample().ledgers;
  const bytes = Buffer.from(damaged[1]!.headerXdr, 'base64');
  bytes[40] = bytes[40]! ^ 1; // inside scpValue
  damaged[1]!.headerXdr = bytes.toString('base64');
  unverified(() => readWindow(damaged), /does not follow|do not match|malformed/);
});

test('removing, adding, reordering or editing a result no longer matches the header', () => {
  const real = proofs[index]!.results;
  const lies = [real.slice(1), [...real, real[0]!], [...real].reverse(), real.map((pair, i) => (i ? pair : [real[1]![0], pair[1]] as [string, string]))];
  for (const results of lies) {
    const damaged = sample().ledgers;
    damaged[index]!.results = results;
    unverified(() => readWindow(damaged), /do not match its header/);
  }
});

test('garbled header, result and hash are reported as malformed', () => {
  const header = sample().ledgers;
  header[0]!.headerXdr = 'AAAA';
  unverified(() => readWindow(header), /malformed/);
  const result = sample().ledgers;
  result[0]!.results[0]![1] = 'AAAA';
  unverified(() => readWindow(result), /malformed/);
  const hash = sample().ledgers;
  hash[0]!.results[0]![0] = 'nope';
  unverified(() => readWindow(hash), /malformed transaction hash/);
});

test('the window must be five consecutive ledgers', () => {
  unverified(() => readWindow(proofs.slice(1)), /expected 5/);
  unverified(() => readWindow([proofs[1]!, proofs[0]!, ...proofs.slice(2)]), /does not follow/);
});

test('a success with an unusable envelope is never verified', () => {
  unverified(() => verifyReceipt(LEDGERS, txHash, '', expected), /malformed/);
  unverified(() => verifyReceipt(LEDGERS, txHash, 'AAAAAgAAAAA=', expected), /malformed/);
  unverified(() => verifyReceipt(LEDGERS, txHash, envelopeXdr.slice(0, 80), expected), /malformed/);
  const other = new TransactionBuilder(new Account(Keypair.random().publicKey(), '1'), {
    fee: '100',
    networkPassphrase: NETWORK,
  })
    .addOperation(Operation.manageData({ name: expected!.name, value: expected!.value }))
    .setTimeout(0)
    .build()
    .toXDR();
  unverified(() => verifyReceipt(LEDGERS, txHash, other, expected), /does not hash/);
});

test('a failed or absent transaction is not verified', () => {
  const failed = new xdr.TransactionResult({
    feeCharged: 100n,
    result: xdr.TransactionResultResult.txBadSeq(),
    ext: xdr.TransactionResultExt.v0(),
  }).toXDR('base64');
  const results = proofs[index]!.results.map(
    ([hash, result]) => [hash, hash === txHash ? failed : result] as [string, string],
  );
  const failedWindow = readWindow(rebuild(proofs, index, results));
  unverified(() => verifyReceipt(failedWindow, txHash, envelopeXdr, expected), /failed in ledger/);

  const without = readWindow(rebuild(proofs, index, proofs[index]!.results.filter(([hash]) => hash !== txHash)));
  unverified(() => verifyReceipt(without, txHash, envelopeXdr, expected), /not in any/);
});

test('a ledger with zero transactions is a real ledger, not a missing one', () => {
  const quiet = (index + 1) % 5;
  const window = readWindow(rebuild(proofs, quiet, []));
  assert.equal(window.length, 5);
  assert.equal(window[quiet]!.successful, 0);
  assert.equal(verifyReceipt(window, txHash, envelopeXdr, expected).ledger, MARKED.sequence);
});

test('the marker must be the expected operation from the expected account', () => {
  const stranger = Keypair.random().publicKey();
  unverified(() => verifyReceipt(LEDGERS, txHash, envelopeXdr, { ...expected!, sourceAccount: stranger }), /account/);
  unverified(() => verifyReceipt(LEDGERS, txHash, envelopeXdr, { ...expected!, value: 'x' }), /name or value/);
  unverified(() => verifyReceipt(LEDGERS, txHash, envelopeXdr, { ...expected!, name: 'x' }), /name or value/);
});

test('a marker with extra operations or a different operation type is refused', () => {
  const key = Keypair.random();
  const build = (...ops: ReturnType<typeof Operation.manageData>[]) => {
    const builder = new TransactionBuilder(new Account(key.publicKey(), '1'), { fee: '100', networkPassphrase: NETWORK });
    ops.forEach((op) => builder.addOperation(op));
    return builder.setTimeout(0).build();
  };
  const marker = Operation.manageData({ name: 'ledger-window:marker', value: 'missing-is-not-zero' });
  const payment = Operation.payment({ destination: key.publicKey(), asset: Asset.native(), amount: '1' });
  for (const tx of [build(marker, marker), build(payment)]) {
    const hash = Buffer.from(tx.hash()).toString('hex');
    // Put a successful result for this transaction into the ledger.
    const template = proofs[index]!.results.find(([h]) => h === txHash)![1];
    const window = readWindow(rebuild(proofs, index, [[hash, template]]));
    unverified(
      () => verifyReceipt(window, hash, tx.toXDR(), { ...expected!, sourceAccount: key.publicKey() }),
      /exactly one ManageData/,
    );
  }
});

test('the evidence file is rejected unless it has the expected shape', () => {
  const good = sample();
  for (const bad of [
    'not json',
    'null',
    JSON.stringify({ ...good, network: 'Public Global Stellar Network ; September 2015' }),
    JSON.stringify({ ...good, txHash: 'abc' }),
    JSON.stringify({ ...good, ledgers: [{ headerXdr: 'AAAA' }] }),
    JSON.stringify({ ...good, expected: { name: 'x' } }),
  ]) {
    unverified(() => parseEvidence(bad), /evidence file/);
  }
});

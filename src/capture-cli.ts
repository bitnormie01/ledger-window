/** `npm run capture -- <transaction hash> [folder]`: build a sample around your own Testnet transaction. */
import { Unverified } from './chain.js';
import { capture, writeSample } from './capture.js';

const [txHash = '', dir = 'my-sample'] = process.argv.slice(2);
if (!/^[0-9a-f]{64}$/.test(txHash)) {
  console.error('Usage: npm run capture -- <64-character Testnet transaction hash> [folder]');
  process.exit(2);
}

try {
  const { evidence, ledgers, receipt } = await capture(txHash, null);
  await writeSample(dir, evidence, ledgers, receipt.ledger);
  console.log(`Verified in ledger ${receipt.ledger}. Sample written to ${dir}/`);
  console.log(`Open it with:  npm start -- --sample ${dir}`);
} catch (error) {
  console.error(error instanceof Unverified ? `Not verified: ${error.message}` : error);
  process.exit(2);
}

// `npm run build && node scripts/capture-samples.mjs` rewrites sample/: the unedited answers of
// real Horizon queries, and one proof bundle holding everything needed to re-check them offline.
import { writeFile } from 'node:fs/promises';
import { check, headline, transactionLine } from '../dist/src/check.js';
import { HORIZON, emptyProof, horizonSource, recording } from '../dist/src/source.js';

const LEDGER = 6387374; // holds the project's marker transaction
const MARKER = 'a14b99fadbea3f3fbce17509a637734e5c21861787c52cde250a61c78a0e39fa';
const FROM = 6387355;
const TO = 6387384;
const transactions = `/ledgers/${LEDGER}/transactions`;

const get = async (path) => {
  const response = await fetch(HORIZON + path);
  if (!response.ok) throw new Error(`${path}: status ${response.status}`);
  return response.text();
};

const all = JSON.parse(await get(`${transactions}?include_failed=true&limit=200`))._embedded.records;
const failed = all.find((record) => !record.successful).hash;

const samples = [
  {
    id: 'ledger-page',
    label: 'Ledgers: one default query',
    story: `Wanted 30 ledgers around a transaction; asked Horizon once and set no limit.`,
    query: `/ledgers?order=asc&cursor=${(BigInt(FROM - 1) << 32n).toString()}`,
    from: FROM,
    to: TO,
    txHash: MARKER,
  },
  {
    id: 'failed-left-out',
    label: 'Transactions: failed ones left out',
    story: 'Reporting a failed transaction; exported its ledger without include_failed=true.',
    query: `${transactions}?limit=200`,
    from: LEDGER,
    to: LEDGER,
    txHash: failed,
  },
  {
    id: 'default-page',
    label: 'Transactions: default page',
    story: 'Exported one ledger and set no limit.',
    query: transactions,
    from: LEDGER,
    to: LEDGER,
    txHash: MARKER,
  },
  {
    id: 'complete',
    label: 'Transactions: complete export',
    story: 'The same ledger with include_failed=true and limit=200.',
    query: `${transactions}?include_failed=true&limit=200`,
    from: LEDGER,
    to: LEDGER,
    txHash: MARKER,
  },
];

const proof = emptyProof();
const source = recording(horizonSource(), proof);
for (const sample of samples) {
  const exportText = await get(sample.query);
  sample.file = `${sample.id}.json`;
  await writeFile(`sample/${sample.file}`, exportText.replace(/\r\n/g, '\n').replace(/\n?$/, '\n'));
  const report = await check({ ...sample, exportText }, source);
  console.log(sample.id, '|', headline(report), '|', transactionLine(report));
}
await writeFile('sample/proof.json', JSON.stringify(proof) + '\n');
await writeFile('sample/samples.json', JSON.stringify(samples, null, 2) + '\n');

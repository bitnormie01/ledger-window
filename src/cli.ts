/**
 * `npm run check -- <export> [--from N --to N] [--tx HASH] [--proof bundle.json] [--save bundle.json]`
 * Exit code: 0 complete, 1 something is missing or wrong, 2 rejected or not verified.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { check, headline, transactionLine, type Report, type Request } from './check.js';
import { emptyProof, horizonSource, parseProof, proofSource, recording } from './source.js';

const USAGE = `Usage: npm run check -- <export.json|csv> [--from N --to N] [--tx HASH]
                       [--proof bundle.json]  check offline against a saved proof bundle
                       [--save bundle.json]   save what was read, for offline re-checks`;

export function describe(report: Report): string {
  const lines = [headline(report)];
  if (report.from !== undefined) {
    const note = report.rangeFromFile ? " (taken from the file: rows lost at either end can't be seen)" : '';
    lines.push(`Range: ledgers ${report.from} to ${report.to}${note}`);
  }
  for (const ledger of report.ledgers) {
    if (ledger.state === 'wrong') lines.push(`  WRONG   ledger ${ledger.sequence}: ${ledger.problems.join('; ')}`);
    else if (ledger.absent) {
      lines.push(`  ledger ${ledger.sequence} lacks ${ledger.absent.length} of ${ledger.transactions} transactions:`);
      for (const tx of ledger.absent) lines.push(`    ${tx.hash}${tx.successful ? '' : '  (failed)'}`);
    } else if (ledger.state === 'missing') {
      const inside = ledger.transactions === undefined ? '' : ` (the ledger has ${ledger.transactions} transactions)`;
      lines.push(`  MISSING ledger ${ledger.sequence}${inside}`);
    }
  }
  if (report.transaction) lines.push(transactionLine(report));
  return lines.join('\n');
}

export async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      from: { type: 'string' },
      to: { type: 'string' },
      tx: { type: 'string' },
      proof: { type: 'string' },
      save: { type: 'string' },
    },
  });
  const file = positionals[0];
  if (!file) {
    console.error(USAGE);
    return 2;
  }
  const request: Request = {
    exportText: await readFile(file, 'utf8'),
    ...(values.from && { from: Number(values.from) }),
    ...(values.to && { to: Number(values.to) }),
    ...(values.tx && { txHash: values.tx }),
  };
  const saved = values.proof ? parseProof(await readFile(values.proof, 'utf8')) : undefined;
  const read = emptyProof();
  const report = await check(request, saved ? proofSource(saved) : recording(horizonSource(), read));
  console.log(
    saved
      ? `Offline replay of a proof bundle saved ${saved.capturedAt}; the network was not contacted.`
      : 'Live check against Stellar Testnet Horizon.',
  );
  console.log(describe(report));
  if (values.save && !saved) await writeFile(values.save, JSON.stringify(read) + '\n');
  if (report.status === 'rejected' || report.status === 'not-verified') return 2;
  if (report.transaction?.status === 'not-verified') return 2;
  return report.status === 'complete' && report.transaction?.inExport !== false ? 0 : 1;
}

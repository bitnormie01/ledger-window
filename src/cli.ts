/**
 * `npm run check -- <export.json|csv> [--replay] [--sample folder]`
 * Exit code: 0 all five headers present, 1 ledgers missing, 2 rejected or not verified.
 */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { check, type Report } from './check.js';
import { loadEvidence } from './evidence.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    replay: { type: 'boolean', default: false },
    sample: { type: 'string', default: fileURLToPath(new URL('../../sample', import.meta.url)) },
  },
});

export function describe(report: Report): string {
  const { coverage, receipt } = report;
  const lines = [
    report.mode === 'live'
      ? `Mode: live, read from Testnet at ${report.checkedAt}`
      : `Mode: dated replay of evidence captured ${report.capturedAt} (network not contacted)`,
  ];
  if ('reason' in coverage) {
    lines.push(`Export: ${coverage.status.toUpperCase()}: ${coverage.reason}`);
  } else {
    lines.push(`Export: ${coverage.present.length}/5 ledger headers present (headers only, not their transactions)`);
    for (const sequence of coverage.missing) lines.push(`  MISSING ledger ${sequence}: no row. Missing is not zero.`);
    for (const ledger of report.ledgers) {
      if (coverage.present.includes(ledger.sequence) && ledger.successful === 0) {
        lines.push(`  ledger ${ledger.sequence} is present and reports 0 successful transactions`);
      }
    }
  }
  if (receipt.status === 'verified') {
    const where = receipt.inMissingLedger === null ? '' : receipt.inMissingLedger ? ', which your file lacks' : ', which your file has';
    lines.push(`Transaction ${report.txHash}`, `  succeeded in ledger ${receipt.ledger}${where}`);
  } else {
    lines.push(`Transaction: NOT VERIFIED: ${receipt.reason}`);
  }
  return lines.join('\n');
}

const file = positionals[0];
if (!file) {
  console.error('Usage: npm run check -- <export.json|export.csv> [--replay] [--sample folder]');
  process.exit(2);
}

try {
  const report = await check(await readFile(file, 'utf8'), await loadEvidence(values.sample), {
    mode: values.replay ? 'replay' : 'live',
  });
  console.log(describe(report));
  const verified = report.receipt.status === 'verified';
  process.exitCode = report.coverage.status === 'complete' && verified ? 0 : report.coverage.status === 'missing' && verified ? 1 : 2;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 2;
}

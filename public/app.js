'use strict';
// Display only. Every judgement is made by the server; this renders what it returned.
const $ = (id) => document.getElementById(id);
const EXPLORER = 'https://stellar.expert/explorer/testnet';
let sample;
let run = 0;

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const short = (hash) => `${hash.slice(0, 8)}…${hash.slice(-6)}`;
const when = (iso) => `${iso.slice(0, 19).replace('T', ' ')} UTC`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function countRows(text) {
  const body = text.trim();
  if (!body.startsWith('{')) return Math.max(0, body.split(/\r?\n/).filter((line) => line.trim()).length - 1);
  try {
    const rows = JSON.parse(body).ledgers;
    return Array.isArray(rows) ? rows.length : null;
  } catch {
    return null;
  }
}

function panel(id, tone, verdict, ...details) {
  const node = $(id);
  node.className = `panel ${tone}`;
  node.querySelector('.verdict').textContent = verdict;
  node.querySelectorAll('.detail').forEach((old) => old.remove());
  for (const detail of details) {
    const line = el('p', 'detail');
    line.append(detail);
    node.append(line);
  }
}

function placeholders() {
  $('ledgers').replaceChildren(
    ...sample.sequences.map((sequence) => {
      const item = el('li');
      item.append(el('span', 'seq', sequence), el('span', 'note', 'not checked'));
      return item;
    }),
  );
}

/** Any change to what is being checked removes the previous answer. */
function reset() {
  run += 1;
  const count = countRows($('export').value);
  $('row-count').textContent = count === null ? 'unreadable file' : plural(count, 'row');
  $('source').className = 'source';
  $('source').textContent = 'Not checked yet.';
  $('proof').hidden = true;
  panel('coverage', '', 'Not checked', 'Headers only. This never says whether every transaction was exported.');
  panel('receipt', '', 'Not checked', 'Looked up on Testnet, never read from your file.');
  placeholders();
}

function use(text, pressed) {
  $('export').value = text;
  $('use-omitted').setAttribute('aria-pressed', String(pressed === 'omitted'));
  $('use-intact').setAttribute('aria-pressed', String(pressed === 'intact'));
  reset();
}

function renderLedgers(report) {
  if (report.ledgers.length === 0) return placeholders();
  const coverage = 'missing' in report.coverage ? report.coverage : null;
  $('ledgers').replaceChildren(
    ...report.ledgers.map((ledger) => {
      const item = el('li');
      const link = el('a', 'seq', ledger.sequence);
      link.href = `${EXPLORER}/ledger/${ledger.sequence}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      item.append(link);
      const real = plural(ledger.successful, 'successful transaction');
      if (!coverage) {
        item.append(el('span', 'note', real));
      } else if (coverage.missing.includes(ledger.sequence)) {
        item.className = 'missing';
        item.append(el('span', 'state', 'NO ROW IN YOUR FILE'), el('span', 'note', `The real ledger has ${real}. Missing is not zero.`));
      } else {
        item.className = 'present';
        item.append(el('span', 'state', 'Row matches'), el('span', 'note', real));
      }
      if (report.receipt.status === 'verified' && report.receipt.ledger === ledger.sequence) {
        item.append(el('span', 'mark', '◆ your transaction'));
      }
      return item;
    }),
  );
}

function render(report) {
  const source = $('source');
  if (report.mode === 'replay') {
    source.className = 'source replay';
    source.textContent = `DATED REPLAY: saved evidence captured ${when(report.capturedAt)}. Testnet was not contacted.`;
  } else {
    source.className = 'source';
    source.textContent = `Live check against Testnet Horizon at ${when(report.checkedAt)}.`;
  }
  renderLedgers(report);

  const { coverage, receipt } = report;
  if (coverage.status === 'complete') {
    panel('coverage', 'good', '5/5 ledger headers present', 'Headers only. This never says whether every transaction was exported.');
  } else if (coverage.status === 'missing') {
    panel(
      'coverage',
      'bad',
      `${coverage.present.length}/5 headers. Missing: ${coverage.missing.join(', ')}`,
      'A missing row means the file says nothing about that ledger. It is not a count of zero.',
    );
  } else {
    const rejected = coverage.status === 'rejected';
    panel('coverage', 'warn', rejected ? 'File rejected' : 'Not verified', coverage.reason);
  }

  if (receipt.status === 'verified') {
    const where =
      receipt.inMissingLedger === null
        ? `It is in ledger ${receipt.ledger}`
        : receipt.inMissingLedger
          ? `It is in ledger ${receipt.ledger}, which your export skipped`
          : `It is in ledger ${receipt.ledger}, which your export has`;
    const link = el('a', '', 'public receipt on Horizon');
    link.href = `https://horizon-testnet.stellar.org/transactions/${report.txHash}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const line = el('span');
    line.append(`Succeeded on Stellar Testnet · ${short(report.txHash)} · `, link);
    panel('receipt', receipt.inMissingLedger ? 'bad' : 'good', where, line);
  } else {
    panel('receipt', 'warn', 'Not verified', receipt.reason);
  }

  $('checks').replaceChildren(...report.checks.map((check) => el('li', '', check)));
  $('proof').hidden = report.checks.length === 0;
}

async function runCheck() {
  reset();
  const mine = run;
  const mode = document.querySelector('input[name=mode]:checked').value;
  $('check').disabled = true;
  $('source').textContent = mode === 'live' ? 'Reading five ledgers from Testnet…' : 'Re-checking the saved evidence…';
  try {
    const response = await fetch('/api/check', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ export: $('export').value, mode }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error);
    if (mine === run) render(body);
  } catch (error) {
    if (mine === run) {
      $('source').textContent = 'The check did not finish.';
      panel('coverage', 'warn', 'Not verified', String(error.message));
      panel('receipt', 'warn', 'Not verified', String(error.message));
    }
  } finally {
    $('check').disabled = false;
  }
}

async function start() {
  const response = await fetch('/api/sample');
  sample = await response.json();
  if (!response.ok) throw new Error(sample.error);
  $('range').textContent = `${sample.sequences[0]} to ${sample.sequences.at(-1)}`;
  const link = $('tx-link');
  link.textContent = short(sample.txHash);
  link.href = `${EXPLORER}/tx/${sample.txHash}`;
  use(sample.omitted, 'omitted');
  $('use-omitted').addEventListener('click', () => use(sample.omitted, 'omitted'));
  $('use-intact').addEventListener('click', () => use(sample.intact, 'intact'));
  $('export').addEventListener('input', () => use($('export').value, ''));
  $('file').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    // Anything over the server's limit is cut here so a huge file is not loaded into the page.
    use(await file.slice(0, 20_000).text(), '');
    event.target.value = '';
  });
  document.querySelectorAll('input[name=mode]').forEach((radio) => radio.addEventListener('change', reset));
  $('check').addEventListener('click', runCheck);
  $('check').disabled = false;
}

start().catch((error) => {
  $('source').textContent = `Could not load the sample: ${error.message}`;
});

/** The page. Every check runs here, in the browser; there is no server behind it. */
import { check, headline, transactionLine, type LedgerState, type Report, type Request } from './check.js';
import { emptyProof, horizonSource, parseProof, proofSource, recording, type Proof } from './source.js';

const EXPLORER = 'https://stellar.expert/explorer/testnet';

interface Sample {
  id: string;
  label: string;
  story: string;
  query: string;
  file: string;
  from: number;
  to: number;
  txHash: string;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => $<HTMLInputElement>(id);
const area = () => $<HTMLTextAreaElement>('export');

function el(tag: string, className = '', text = ''): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function link(href: string, text: string): HTMLAnchorElement {
  const node = el('a', 'mono', text) as HTMLAnchorElement;
  node.href = href;
  node.target = '_blank';
  node.rel = 'noopener noreferrer';
  return node;
}

let saved: Proof | undefined; // the bundle used by offline replay
let sampleProof: Proof | undefined;
let lastRead: Proof | undefined; // what the last live check read
let lastReport: Report | undefined;
let run = 0;

/** Any change to what is being checked removes the previous answer. */
function reset() {
  run += 1;
  $('result').hidden = true;
  $('status').textContent = '';
}

function download(name: string, body: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body]));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function cell(ledger: LedgerState): HTMLElement {
  const words = { present: 'listed', missing: ledger.absent ? 'incomplete' : 'missing', wrong: 'wrong' };
  const item = el('li', ledger.state);
  item.append(link(`${EXPLORER}/ledger/${ledger.sequence}`, String(ledger.sequence)), el('span', 'state', words[ledger.state]));
  if (ledger.absent) item.append(el('span', 'note', `${ledger.absent.length} of ${ledger.transactions} absent`));
  else if (ledger.transactions !== undefined) item.append(el('span', 'note', `${ledger.transactions} transactions`));
  for (const problem of ledger.problems) item.append(el('span', 'note', problem));
  return item;
}

function render(report: Report, source: string) {
  lastReport = report;
  $('result').hidden = false;
  $('status').textContent = source;
  const tone = report.status === 'complete' ? 'good' : report.status === 'incomplete' ? 'bad' : 'warn';
  $('headline').className = tone;
  $('headline').textContent = headline(report);
  $('range').textContent =
    report.from === undefined || report.ledgers.length === 0
      ? ''
      : `${report.rows} rows read as a ${report.format} ${report.kind === 'ledgers' ? 'ledger' : 'transaction'} export, ` +
        `checked against ledgers ${report.from} to ${report.to}.` +
        (report.rangeFromFile ? ' The range came from the file, so rows lost at either end cannot be seen.' : '');

  const tx = report.transaction;
  const line = $('transaction');
  line.hidden = !tx;
  if (tx) {
    line.className = tx.status === 'not-verified' ? 'warn' : tx.inExport ? 'good' : 'bad';
    line.replaceChildren(`${transactionLine(report)} · `, link(`${EXPLORER}/tx/${tx.hash}`, `${tx.hash.slice(0, 12)}…`));
  }

  // Long complete stretches are noise: show every problem ledger, and at most 60 cells in all.
  const problems = report.ledgers.filter((l) => l.state !== 'present');
  const shown = report.ledgers.length <= 60 ? report.ledgers : problems.slice(0, 60);
  $('ledgers').replaceChildren(...shown.map(cell));

  const absent = report.ledgers.flatMap((l) => (l.absent ?? []).map((t) => ({ ...t, ledger: l.sequence })));
  $('absent').hidden = absent.length === 0;
  $('absent-list').replaceChildren(
    ...absent.slice(0, 100).map((t) => {
      const item = el('li');
      item.append(link(`${EXPLORER}/tx/${t.hash}`, t.hash), ` ledger ${t.ledger}${t.successful ? '' : ', FAILED'}`);
      return item;
    }),
  );

  $('checks').replaceChildren(...report.checks.map((text) => el('li', '', text)));
  $('save-missing').hidden = report.status !== 'incomplete';
  $('save-proof').hidden = !lastRead || report.checks.length === 0;
}

function missingCsv(report: Report): string {
  const rows = report.ledgers.flatMap((l) => {
    if (l.absent) return l.absent.map((t) => `${l.sequence},${t.hash},missing transaction`);
    return l.state === 'present' ? [] : [`${l.sequence},,${l.state} ledger ${l.problems.join('; ')}`];
  });
  return ['ledger,transaction_hash,problem', ...rows].join('\n') + '\n';
}

async function runCheck() {
  reset();
  const mine = run;
  const live = input('mode-live').checked;
  const button = $<HTMLButtonElement>('check');
  const number = (id: string) => (input(id).value.trim() === '' ? undefined : Number(input(id).value));
  const from = number('from');
  const to = number('to');
  const txHash = input('tx').value.trim();
  const request: Request = {
    exportText: area().value,
    ...(from !== undefined && { from }),
    ...(to !== undefined && { to }),
    ...(txHash && { txHash }),
  };
  button.disabled = true;
  $('status').textContent = live ? 'Reading ledgers from Testnet…' : 'Re-checking the saved bytes…';
  try {
    if (!live && !saved) throw new Error('No proof bundle is loaded.');
    lastRead = live ? emptyProof() : undefined;
    const report = await check(request, lastRead ? recording(horizonSource(), lastRead) : proofSource(saved!));
    if (mine !== run) return;
    render(
      report,
      live
        ? `Live check against Testnet Horizon, ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC.`
        : `OFFLINE REPLAY of a proof bundle saved ${saved!.capturedAt.slice(0, 10)}. Testnet was not contacted.`,
    );
  } catch (error) {
    if (mine === run) $('status').textContent = `The check did not finish: ${(error as Error).message}`;
  } finally {
    button.disabled = false;
  }
}

async function fetchText(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: status ${response.status}`);
  return response.text();
}

async function loadSample(sample: Sample) {
  reset();
  const mine = run;
  saved = sampleProof;
  const text = await fetchText(`sample/${sample.file}`);
  if (mine !== run) return;
  area().value = text;
  input('from').value = String(sample.from);
  input('to').value = String(sample.to);
  input('tx').value = sample.txHash;
  $('story').replaceChildren(
    `${sample.story} This is Horizon's unedited answer to `,
    link(`https://horizon-testnet.stellar.org${sample.query}`, `GET ${sample.query}`),
  );
  await runCheck();
  // Testnet is reset from time to time. A sample must still be checkable then, clearly labelled.
  if (input('mode-live').checked && lastReport?.status === 'not-verified') {
    const why = lastReport.reason;
    input('mode-replay').checked = true;
    await runCheck();
    $('status').textContent = `The live check failed (${why}). ${$('status').textContent}`;
  }
}

async function start() {
  const samples = JSON.parse(await fetchText('sample/samples.json')) as Sample[];
  saved = sampleProof = parseProof(await fetchText('sample/proof.json'));
  $('samples').replaceChildren(
    ...samples.map((sample) => {
      const button = el('button', '', sample.label) as HTMLButtonElement;
      button.type = 'button';
      button.addEventListener('click', () => {
        for (const other of $('samples').children) other.setAttribute('aria-pressed', String(other === button));
        void loadSample(sample);
      });
      return button;
    }),
  );
  for (const node of document.querySelectorAll('input, textarea')) {
    node.addEventListener('input', reset);
  }
  input('file').addEventListener('change', async () => {
    const file = input('file').files?.[0];
    if (!file) return;
    area().value = await file.slice(0, 4_200_000).text();
    for (const id of ['from', 'to', 'tx']) input(id).value = '';
    $('story').textContent = `Your file: ${file.name}. It is read in this browser and is not uploaded.`;
    input('file').value = '';
    reset();
  });
  input('proof-file').addEventListener('change', async () => {
    const file = input('proof-file').files?.[0];
    if (!file) return;
    try {
      saved = parseProof(await file.text());
      input('mode-replay').checked = true;
      reset();
      $('status').textContent = `Proof bundle loaded (saved ${saved.capturedAt.slice(0, 10)}).`;
    } catch (error) {
      $('status').textContent = (error as Error).message;
    }
    input('proof-file').value = '';
  });
  $('check').addEventListener('click', () => void runCheck());
  $('save-proof').addEventListener('click', () => download('ledger-window-proof.json', JSON.stringify(lastRead)));
  $('save-missing').addEventListener('click', () => download('ledger-window-missing.csv', missingCsv(lastReport!)));
  $<HTMLButtonElement>('check').disabled = false;
}

start().catch((error: Error) => {
  $('status').textContent = `Could not load the samples: ${error.message}`;
});

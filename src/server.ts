/**
 * Loopback-only web page. It serves three static files and one check endpoint;
 * it stores nothing, signs nothing and only ever calls Testnet Horizon.
 */
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readWindow } from './chain.js';
import { check } from './check.js';
import { loadEvidence } from './evidence.js';
import { MAX_EXPORT_BYTES } from './export.js';
import type { Fetch } from './horizon.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PAGES: Record<string, [file: string, type: string]> = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};
const HEADERS = {
  'content-security-policy': "default-src 'self'; img-src data:",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};

function send(res: ServerResponse, status: number, type: string, body: string | Buffer) {
  res.writeHead(status, { ...HEADERS, 'content-type': type }).end(body);
}
const json = (res: ServerResponse, status: number, value: unknown) =>
  send(res, status, 'application/json; charset=utf-8', JSON.stringify(value));

async function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size <= limit) chunks.push(chunk as Buffer);
  }
  return size > limit ? null : Buffer.concat(chunks).toString('utf8');
}

export function app(sampleDir: string, fetchImpl?: Fetch): Server {
  return createServer(async (req, res) => {
    try {
      // Refuse other host names so a web page cannot reach this server through DNS rebinding.
      const host = (req.headers.host ?? '').replace(/:\d+$/, '');
      if (host !== '127.0.0.1' && host !== 'localhost') return json(res, 403, { error: 'unknown host' });
      const url = new URL(req.url ?? '/', 'http://localhost');

      const page = req.method === 'GET' ? PAGES[url.pathname] : undefined;
      if (page) return send(res, 200, page[1], await readFile(join(ROOT, 'public', page[0])));

      if (req.method === 'GET' && url.pathname === '/api/sample') {
        const evidence = await loadEvidence(sampleDir);
        const ledgers = readWindow(evidence.ledgers);
        return json(res, 200, {
          sequences: ledgers.map((ledger) => ledger.sequence),
          txHash: evidence.txHash,
          capturedAt: evidence.capturedAt,
          isMarker: evidence.expected !== null,
          intact: await readFile(join(sampleDir, 'intact.json'), 'utf8'),
          omitted: await readFile(join(sampleDir, 'omitted.json'), 'utf8'),
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/check') {
        // A JSON content type forces a CORS preflight for other origins, which is never answered.
        if (!req.headers['content-type']?.startsWith('application/json')) {
          return json(res, 415, { error: 'send application/json' });
        }
        const body = await readBody(req, MAX_EXPORT_BYTES * 2);
        if (body === null) return json(res, 413, { error: 'the file is larger than 16 KB' });
        let input: { export?: unknown; mode?: unknown };
        try {
          input = JSON.parse(body) ?? {};
        } catch {
          return json(res, 400, { error: 'bad request' });
        }
        if (typeof input.export !== 'string' || (input.mode !== 'live' && input.mode !== 'replay')) {
          return json(res, 400, { error: 'send "export" text and "mode" live or replay' });
        }
        const report = await check(input.export, await loadEvidence(sampleDir), {
          mode: input.mode,
          ...(fetchImpl && { fetchImpl }),
        });
        return json(res, 200, report);
      }

      return json(res, 404, { error: 'not found' });
    } catch (error) {
      console.error(error);
      return json(res, 500, { error: error instanceof Error ? error.message : 'unexpected error' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: {
      sample: { type: 'string', default: join(ROOT, 'sample') },
      port: { type: 'string', default: process.env['PORT'] ?? '4173' },
    },
  });
  const sampleDir = resolve(values.sample);
  await loadEvidence(sampleDir).catch((error: Error) => {
    console.error(`Cannot start: ${error.message}`);
    process.exit(2);
  });
  app(sampleDir).listen(Number(values.port), '127.0.0.1', () => {
    console.log(`Ledger Window is at http://127.0.0.1:${values.port}  (Ctrl+C to stop)`);
  });
}

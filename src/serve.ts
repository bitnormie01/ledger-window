/** A loopback static server for the built page, so that no other tool is needed to try it. */
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export function serve(root: string): Server {
  return createServer(async (req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    const file = join(root, normalize(path === '/' ? 'index.html' : path));
    const type = TYPES[extname(file)];
    const body = type && file.startsWith(root + sep) ? await readFile(file).catch(() => null) : null;
    if (!body) return void res.writeHead(404).end('not found');
    res.writeHead(200, { 'content-type': type!, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' }).end(body);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { port: { type: 'string', default: process.env['PORT'] ?? '4173' } } });
  const root = fileURLToPath(new URL('../../site', import.meta.url));
  serve(root).listen(Number(values.port), '127.0.0.1', () => {
    console.log(`Ledger Window is at http://127.0.0.1:${values.port}  (Ctrl+C to stop)`);
  });
}

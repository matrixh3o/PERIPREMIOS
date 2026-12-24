import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const project = resolve(import.meta.dirname, '..');
const root = process.argv.includes('--dist') ? resolve(project, 'dist') : project;
const portArg = process.argv.indexOf('--port');
const port = Number(portArg >= 0 ? process.argv[portArg + 1] : process.env.PORT || 4173);
const mime = { '.woff2': 'font/woff2', '.otf': 'font/otf', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

createServer(async (req, res) => {
  try {
    let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    // Permite comprobar exactamente la subruta que usará GitHub Pages.
    pathname = pathname.replace(/^\/PERIPREMIOS(?=\/|$)/, '') || '/';
    if (pathname === '/') pathname = '/index.html';
    let file = resolve(root, `.${pathname}`);
    if (!file.startsWith(root + sep) || pathname.split('/').some(part => part.startsWith('.'))
      || /\.(?:env|pem|key)$/i.test(file)) {
      res.writeHead(403).end('Acceso denegado'); return;
    }
    if (pathname === '/src/config.js' && !process.argv.includes('--dist') && process.env.PUBLIC_ADMIN_PASSWORD) {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(`export const ADMIN_PASSWORD = ${JSON.stringify(process.env.PUBLIC_ADMIN_PASSWORD)};`); return;
    }
    if (pathname === '/favicon.svg' && !process.argv.includes('--dist')) file = resolve(root, 'public/favicon.svg');
    if (!(await stat(file)).isFile()) throw new Error('No es un archivo');
    res.writeHead(200, { 'Content-Type': `${mime[extname(file)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(await readFile(file));
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('No encontrado'); }
}).listen(port, '127.0.0.1', () => console.log(`PERIPREMIOS: http://127.0.0.1:${port}/PERIPREMIOS/`));

// servidor.mjs — Servidor local sin dependencias: node servidor.mjs → http://localhost:8080
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = dirname(fileURLToPath(import.meta.url));
const puerto = Number(process.env.PORT || process.argv[2] || 8080);
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.json': 'application/json' };

createServer(async (req, res) => {
  let ruta = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  if (ruta.endsWith('/')) ruta += 'index.html';
  const archivo = normalize(join(raiz, ruta));
  if (!archivo.startsWith(raiz)) return res.writeHead(403).end();
  let datos;
  try { datos = await readFile(archivo); } catch { return res.writeHead(404).end('No encontrado'); }
  res.writeHead(200, { 'Content-Type': tipos[extname(archivo)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(datos);
}).listen(puerto, () => console.log(`Copa Arena en http://localhost:${puerto}`));

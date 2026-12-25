#!/usr/bin/env node
// 本地预览 + 编辑保存服务（零依赖）
// 用法：node scripts/serve.mjs <deck 目录或 index.html> [--port=5310]
// 打开后按 E 进入编辑模式，Ctrl+S 直接写回 HTML（首次保存前自动备份为 .bak）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const target = path.resolve(argv.find(a => !a.startsWith('--')) || '.');
const port = parseInt((argv.find(a => a.startsWith('--port=')) || '=5310').split('=')[1], 10);
const root = fs.statSync(target).isDirectory() ? target : path.dirname(target);
const entry = fs.statSync(target).isDirectory() ? 'index.html' : path.basename(target);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };

const safe = p => { const abs = path.resolve(root, '.' + decodeURIComponent(p)); return abs.startsWith(root) ? abs : null; };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/__pf/save') {
    let p = url.searchParams.get('path') || '/';
    if (p.endsWith('/')) p += entry;
    const file = safe(p);
    if (!file || !/\.html?$/i.test(file)) { res.writeHead(400); return res.end('bad path'); }
    let body = '';
    req.setEncoding('utf8');
    req.on('data', c => { body += c; if (body.length > 50e6) req.destroy(); });
    req.on('end', () => {
      if (!body.startsWith('<!doctype html>')) { res.writeHead(400); return res.end('bad body'); }
      const bak = file + '.bak';
      if (fs.existsSync(file) && !fs.existsSync(bak)) fs.copyFileSync(file, bak);
      fs.writeFileSync(file, body, 'utf8');
      console.log(`✔ 已保存 ${path.relative(root, file)}（${(body.length / 1024).toFixed(0)} KB）`);
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('ok');
    });
    return;
  }
  let file = safe(url.pathname === '/' ? '/' + entry : url.pathname);
  if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => {
  console.log(`预览：http://127.0.0.1:${port}/  （按 E 编辑，Ctrl+S 保存回 ${entry}）`);
  console.log('按 Ctrl+C 停止');
});

#!/usr/bin/env node
// 把 skill 最新的引擎文件同步到已有 deck 的 _forge/（引擎升级后用）
// 用法：node scripts/update-engine.mjs <deck 目录> [<deck 目录> ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const engine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../engine');
const dirs = process.argv.slice(2);
if (!dirs.length) { console.error('用法：node scripts/update-engine.mjs <deck 目录> ...'); process.exit(1); }
for (const d of dirs) {
  const f = path.join(path.resolve(d), '_forge');
  if (!fs.existsSync(f)) { console.log(`· 跳过（没有 _forge）：${d}`); continue; }
  fs.mkdirSync(path.join(f, 'themes'), { recursive: true });
  for (const x of ['base.css', 'runtime.js', 'charts.js', 'editor.js']) fs.copyFileSync(path.join(engine, x), path.join(f, x));
  for (const t of fs.readdirSync(path.join(engine, 'themes'))) fs.copyFileSync(path.join(engine, 'themes', t), path.join(f, 'themes', t));
  console.log(`✔ 已更新 ${d}`);
}

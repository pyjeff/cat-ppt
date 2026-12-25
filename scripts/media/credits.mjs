// 素材来源登记：每个 deck 的 media/CREDITS.json
import fs from 'node:fs';
import path from 'node:path';

export function addCredit(file, info) {
  const abs = path.resolve(file);
  const ledger = path.join(path.dirname(abs), 'CREDITS.json');
  let list = [];
  try { list = JSON.parse(fs.readFileSync(ledger, 'utf8')); } catch { }
  list = list.filter(x => x.file !== path.basename(abs));
  list.push({ file: path.basename(abs), ...info, addedAt: new Date().toISOString().slice(0, 10) });
  fs.writeFileSync(ledger, JSON.stringify(list, null, 2));
}

#!/usr/bin/env node
// 用本机 Codex CLI 的生图能力批量生成图片
// 用法：node scripts/media/gen-image.mjs <jobs.json> [--concurrency=3]
// jobs.json 每项：
//   out          输出文件（相对 jobs.json）
//   prompt       画面描述（建议英文；设计稿里要出现的中文文字原样写在引号里）
//   aspect       wide(16:9) | landscape(3:2) | portrait(2:3) | tall(9:16) | xhs(3:4) | square
//   refs         参考图路径数组（相对 jobs.json），如母图、品牌 Logo、本页原稿
//   refRole      参考图的用法说明，如 "Image 1 is the mother design of this deck: keep the same world, character, medium, palette and light; redesign layout and text completely."
//   text         true = 允许画面里出现文字（整页设计稿用）；默认禁止文字
//   transparent  true = 透明底物件（拿不到透明图时自动用纯绿底抠图）
// 已存在的 out 会跳过（删掉文件可重新生成）。每张图写入同目录 CREDITS.json。
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { addCredit } from './credits.mjs';
import { inspect, keyOut, closeImageOps } from '../lib/imageops.mjs';

const argv = process.argv.slice(2);
const jobsFile = argv.find(a => !a.startsWith('--'));
const conc = parseInt((argv.find(a => a.startsWith('--concurrency=')) || '=3').split('=')[1], 10);
if (!jobsFile) { console.error('用法：node scripts/media/gen-image.mjs <jobs.json> [--concurrency=3]'); process.exit(1); }
const base = path.dirname(path.resolve(jobsFile));
const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8')).map(j => ({
  ...j, out: path.resolve(base, j.out), refs: (j.refs || []).map(r => path.resolve(base, r)),
}));
const ASPECT = {
  wide: 'widescreen 16:9 landscape (for example 1536x864 or 1672x941)',
  landscape: 'landscape 3:2', portrait: 'portrait 2:3', tall: 'vertical 9:16',
  xhs: 'portrait 3:4 (for example 1104x1472)', square: 'square 1:1',
};

function run(job) {
  return new Promise(resolve => {
    const work = path.join(path.dirname(job.out), '.codex-work', path.basename(job.out, path.extname(job.out)));
    fs.rmSync(work, { recursive: true, force: true });
    fs.mkdirSync(work, { recursive: true });
    const lines = ['Use your built-in image generation tool to create exactly ONE image. Do not write code, scripts or SVG, and do not draw it programmatically.'];
    if (job.refs.length) {
      lines.push(`${job.refs.length} reference image(s) are attached in order (Image 1${job.refs.length > 1 ? ' … Image ' + job.refs.length : ''}). Pass them to the image generation tool as reference/input images.`);
      if (job.refRole) lines.push('How to use the references: ' + job.refRole);
    }
    lines.push(`Image description: ${job.prompt}`);
    lines.push(`Aspect ratio: ${ASPECT[job.aspect || 'wide'] || job.aspect}.`);
    if (job.text) lines.push('Render every piece of text exactly as quoted in the description, in clean, correctly spelled print typography (Chinese characters must be correct and legible). Do not add any other text, watermarks or logos.');
    else lines.push('Absolutely no text, letters, numbers, watermarks or logos inside the image.');
    if (job.transparent) lines.push('The subject must be isolated on a TRANSPARENT background (PNG with alpha). If transparency is not supported, put it on a perfectly flat pure green #00FF00 background with no shadow, no floor and no gradient, and keep every part of the subject away from green.');
    lines.push('Save the final image into the current working directory as image.png, then reply with the single word DONE.');
    const imgArgs = job.refs.map(r => `-i "${r}"`).join(' ');
    const t0 = Date.now();
    // 提示词走 stdin（"-"），避免 Windows shell 拆分参数
    const cp = spawn(`codex exec --skip-git-repo-check -s workspace-write ${imgArgs} -C "${work}" -`, { shell: true, windowsHide: true });
    cp.stdin.end(lines.join('\n'));
    let log = '';
    cp.stdout.on('data', d => { log += d; });
    cp.stderr.on('data', d => { log += d; });
    cp.on('close', async code => {
      const pics = fs.readdirSync(work).filter(f => /\.(png|jpe?g|webp)$/i.test(f)).map(f => path.join(work, f))
        .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
      const sec = ((Date.now() - t0) / 1000).toFixed(0);
      if (!pics.length) {
        fs.writeFileSync(work + '.log', log);
        console.log(`✖ ${path.basename(job.out)} 生成失败（${sec}s，退出码 ${code}），日志：${work}.log`);
        return resolve(false);
      }
      let note = '';
      if (job.transparent) {
        const info = await inspect(pics[0]);
        if (info.transparentRatio > 0.05) { fs.copyFileSync(pics[0], job.out); note = '原生透明'; }
        else { const r = await keyOut(pics[0], job.out); note = `抠底 rgb(${r.key.join(',')}) → ${r.w}×${r.h}`; }
      } else fs.copyFileSync(pics[0], job.out);
      fs.rmSync(work, { recursive: true, force: true });
      addCredit(job.out, {
        source: 'AI 生成（Codex 生图）', prompt: job.prompt, license: '自有生成内容',
        refs: job.refs.map(r => path.relative(path.dirname(job.out), r)), kind: job.text ? '设计稿' : job.transparent ? '透明物件' : '插图',
      });
      console.log(`✔ ${path.basename(job.out)}（${sec}s，${(fs.statSync(job.out).size / 1024).toFixed(0)} KB${note ? '，' + note : ''}）`);
      resolve(true);
    });
  });
}

const todo = jobs.filter(j => { if (fs.existsSync(j.out)) { console.log(`· 跳过已存在：${path.basename(j.out)}`); return false; } fs.mkdirSync(path.dirname(j.out), { recursive: true }); return true; });
let idx = 0, ok = 0;
async function worker() { while (idx < todo.length) { const j = todo[idx++]; if (await run(j)) ok++; } }
await Promise.all(Array.from({ length: Math.max(1, conc) }, worker));
await closeImageOps();
console.log(`完成：${ok}/${todo.length} 张`);
for (const j of jobs) { const w = path.join(path.dirname(j.out), '.codex-work'); try { if (!fs.readdirSync(w).length) fs.rmdirSync(w); } catch { } }
process.exit(ok === todo.length ? 0 : 1);

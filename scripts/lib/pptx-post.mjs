// PPTX 后处理（直接改 OOXML）：
//  1. 中文字体：拉丁字体（如 Consolas、Segoe UI）的 run 把 <a:ea> 换成对应的中文字体
//  2. 切换效果：fade / push / morph（一镜到底，按 "!!名字" 配对）
//  3. 入场动画：带 pfA 命名的对象生成 <p:timing>，翻到该页自动错峰淡入
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const JSZip = require('jszip');

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function transitionXml(kind, dur) {
  const ms = Math.max(200, Math.min(5000, parseInt(dur || '', 10) || (kind === 'morph' ? 1200 : 600)));
  const spd = ms <= 400 ? 'fast' : ms <= 900 ? 'med' : 'slow';
  if (kind === 'fade') return `<p:transition spd="${spd}"><p:fade/></p:transition>`;
  if (kind === 'push') return `<p:transition spd="${spd}"><p:push dir="u"/></p:transition>`;
  if (kind === 'morph') return '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">'
    + '<mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">'
    + `<p:transition xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" spd="slow" p14:dur="${ms}"><p159:morph option="byObject"/></p:transition>`
    + '</mc:Choice><mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>';
  return '';
}

function timingXml(targets) {
  // targets: [{ spid, order, isText }]，按 order 错峰，全部自动播放（翻页后开始）
  let id = 4;
  const effects = targets.map(t => {
    const delay = Math.round(t.order * 150);
    const a = ++id, b = ++id, c = ++id;
    return `<p:par><p:cTn id="${a}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold"${t.isText ? ' grpId="0"' : ''} nodeType="withEffect">`
      + `<p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>`
      + `<p:set><p:cBhvr><p:cTn id="${b}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${t.spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`
      + `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${c}" dur="500"/><p:tgtEl><p:spTgt spid="${t.spid}"/></p:tgtEl></p:cBhvr></p:animEffect>`
      + '</p:childTnLst></p:cTn></p:par>';
  }).join('');
  const bld = targets.filter(t => t.isText).map(t => `<p:bldP spid="${t.spid}" grpId="0" animBg="1"/>`).join('');
  return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
    + '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
    + '<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>'
    + `<p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effects}</p:childTnLst></p:cTn></p:par>`
    + '</p:childTnLst></p:cTn></p:par>'
    + '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
    + '</p:childTnLst></p:cTn></p:par></p:tnLst>'
    + (bld ? `<p:bldLst>${bld}</p:bldLst>` : '') + '</p:timing>';
}

/**
 * @param {Buffer} buf     pptxgenjs 输出
 * @param {object} o
 *   eaMap:   { latinFont: cjkFont }
 *   slides:  [{ transition, transitionDur }]
 * @returns {Promise<{buf:Buffer, stats:object}>}
 */
export async function postProcess(buf, { eaMap = {}, slides = [] } = {}) {
  const zip = await JSZip.loadAsync(buf);
  const stats = { eaFixed: 0, transitions: 0, animated: 0 };
  for (let i = 1; ; i++) {
    const f = zip.file(`ppt/slides/slide${i}.xml`);
    if (!f) break;
    let xml = await f.async('string');

    // 1. 中文字体
    for (const [latin, ea] of Object.entries(eaMap)) {
      const re = new RegExp(`(<a:latin typeface="${esc(latin)}"[^>]*/>)<a:ea typeface="${esc(latin)}"`, 'g');
      xml = xml.replace(re, (m, a) => { stats.eaFixed++; return `${a}<a:ea typeface="${ea}"`; });
    }

    // 2/3. 切换与动画（插在 </p:sld> 前，位于 clrMapOvr 之后）
    const meta = slides[i - 1] || {};
    const targets = [];
    for (const m of xml.matchAll(/<p:(sp|pic|graphicFrame)>[\s\S]*?<p:cNvPr id="(\d+)" name="pfA(\d+)_[^"]*"/g)) {
      targets.push({ spid: m[2], order: parseInt(m[3], 10), isText: m[1] === 'sp' });
    }
    targets.sort((a, b) => a.order - b.order);
    let tail = '';
    const tx = transitionXml(meta.transition, meta.transitionDur);
    if (tx) { tail += tx; stats.transitions++; }
    if (targets.length) { tail += timingXml(targets); stats.animated += targets.length; }
    if (tail) {
      xml = xml.replace(/<p:transition[\s\S]*?<\/p:transition>|<p:timing>[\s\S]*?<\/p:timing>/g, '');
      xml = xml.includes('<p:extLst>') && /<\/p:clrMapOvr>\s*<p:extLst>/.test(xml)
        ? xml.replace(/(<\/p:clrMapOvr>)/, `$1${tail}`)
        : xml.replace(/<\/p:sld>\s*$/, `${tail}</p:sld>`);
    }
    zip.file(`ppt/slides/slide${i}.xml`, xml);
  }
  const out = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { buf: out, stats };
}

// 文字垂直位置修正（由 scripts/dev/calibrate.mjs 实测拟合）
// 同一行文字放在相同行框顶边时，PPT 渲染比浏览器偏移 dTop = a*行高 + b*字号 + c（px，正数=更低）
// 2026-11-29 · Microsoft YaHei 常规/粗体 · WPS 演示渲染 · 最大残差 2.2px
// 换字体或换渲染器（PowerPoint）后可重跑校准更新这里
export const TEXT_OFFSET = { a: 0.2392, b: -0.3631, c: 0.125 };

export function textOffsetPx(lineHeightPx, fontSizePx) {
  const { a, b, c } = TEXT_OFFSET;
  return a * lineHeightPx + b * fontSizePx + c;
}

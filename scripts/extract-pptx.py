#!/usr/bin/env python3
"""翻新旧 PPT：拆出每页的文字、表格、演讲备注和嵌入图片（去重），供重新设计时复用。

用法：python scripts/extract-pptx.py <旧.pptx> [输出目录]
输出：
  <输出目录>/outline.md      逐页文字、表格（Markdown）、备注、图片引用
  <输出目录>/outline.json    同上的结构化数据
  <输出目录>/media/          去重后的嵌入图片（按首次出现命名 sNN-k.ext）
依赖：python-pptx
"""
import hashlib
import json
import sys
from pathlib import Path

from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE


def walk(shapes):
    for sh in shapes:
        if sh.shape_type == MSO_SHAPE_TYPE.GROUP:
            yield from walk(sh.shapes)
        else:
            yield sh


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else src.with_suffix('') .parent / (src.stem + '_extracted')
    media = out / 'media'
    media.mkdir(parents=True, exist_ok=True)
    prs = Presentation(str(src))
    seen = {}
    slides = []
    for i, slide in enumerate(prs.slides, 1):
        item = {'index': i, 'title': '', 'texts': [], 'tables': [], 'images': [], 'notes': ''}
        if slide.shapes.title is not None and slide.shapes.title.has_text_frame:
            item['title'] = slide.shapes.title.text_frame.text.strip()
        k = 0
        for sh in walk(slide.shapes):
            if sh.has_text_frame and sh != slide.shapes.title:
                t = '\n'.join(p.text for p in sh.text_frame.paragraphs).strip()
                if t:
                    item['texts'].append(t)
            if getattr(sh, 'has_table', False) and sh.has_table:
                rows = [[c.text.strip().replace('\n', ' ') for c in r.cells] for r in sh.table.rows]
                item['tables'].append(rows)
            if sh.shape_type == MSO_SHAPE_TYPE.PICTURE:
                blob = sh.image.blob
                h = hashlib.md5(blob).hexdigest()
                if h not in seen:
                    k += 1
                    name = f's{i:02d}-{k}.{sh.image.ext}'
                    (media / name).write_bytes(blob)
                    seen[h] = name
                item['images'].append(seen[h])
        if slide.has_notes_slide:
            item['notes'] = slide.notes_slide.notes_text_frame.text.strip()
        slides.append(item)

    (out / 'outline.json').write_text(json.dumps(slides, ensure_ascii=False, indent=2), encoding='utf-8')
    md = [f'# {src.name} 拆解结果（{len(slides)} 页）\n']
    for s in slides:
        md.append(f"## 第 {s['index']} 页 {s['title']}\n")
        for t in s['texts']:
            md.append(t + '\n')
        for tb in s['tables']:
            if not tb:
                continue
            md.append('| ' + ' | '.join(tb[0]) + ' |')
            md.append('|' + '---|' * len(tb[0]))
            for r in tb[1:]:
                md.append('| ' + ' | '.join(r) + ' |')
            md.append('')
        if s['images']:
            md.append('图片：' + '、'.join(f'media/{x}' for x in s['images']) + '\n')
        if s['notes']:
            md.append('> 备注：' + s['notes'].replace('\n', ' ') + '\n')
    (out / 'outline.md').write_text('\n'.join(md), encoding='utf-8')
    print(f'✔ 已拆解 {len(slides)} 页，去重图片 {len(seen)} 张 → {out}')


if __name__ == '__main__':
    main()

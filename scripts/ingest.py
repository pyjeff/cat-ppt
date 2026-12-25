#!/usr/bin/env python3
"""
ppt-forge 多源文档统一解析器 (ingest.py)
支持将用户的教案、年报、方案、旧 PPT、数据表等原始资料解析为结构化 Markdown 知识底座：
  - .md / .txt / .html
  - .docx（纯标准库 zipfile + XML 解析，支持标题、正文、表格）
  - .pptx（纯标准库 zipfile + XML 解析，支持逐页文字与演讲备注）
  - .xlsx（纯标准库 zipfile + XML 解析，支持多工作表转 Markdown 表格）
  - .csv（纯标准库 csv 解析）
  - .pdf（优先调用 pypdf / fitz / pdfplumber）

用法：
  python ingest.py <输入文件或目录> [输出.md路径]
"""

import csv
import io
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path


def read_text_auto(path: Path) -> str:
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "utf-8", "gb18030", "gbk", "utf-16"):
        try:
            return raw.decode(enc)
        except Exception:
            continue
    return raw.decode("utf-8", errors="replace")


def parse_docx(path: Path) -> str:
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    lines = []
    with zipfile.ZipFile(path) as z:
        if "word/document.xml" not in z.namelist():
            return ""
        root = ET.fromstring(z.read("word/document.xml"))
        body = root.find("w:body", ns)
        if body is None:
            return ""
        for child in body:
            tag = child.tag.split("}")[-1]
            if tag == "p":
                pstyle = child.find("w:pPr/w:pStyle", ns)
                style_val = pstyle.attrib.get(f"{{{ns['w']}}}val", "") if pstyle is not None else ""
                texts = [t.text for t in child.findall(".//w:t", ns) if t.text]
                txt = "".join(texts).strip()
                if not txt:
                    continue
                m = re.search(r"Heading(\d)|标题\s*(\d)", style_val, re.I)
                if m:
                    lvl = int(m.group(1) or m.group(2))
                    lines.append(f"{'#' * min(lvl + 1, 4)} {txt}")
                else:
                    lines.append(txt)
            elif tag == "tbl":
                rows = []
                for tr in child.findall("w:tr", ns):
                    cells = []
                    for tc in tr.findall("w:tc", ns):
                        ct = "".join(t.text for t in tc.findall(".//w:t", ns) if t.text).strip()
                        cells.append(ct.replace("\n", " ").replace("|", "\\|"))
                    if any(cells):
                        rows.append(cells)
                if rows:
                    col_n = max(len(r) for r in rows)
                    rows = [r + [""] * (col_n - len(r)) for r in rows]
                    lines.append("")
                    lines.append("| " + " | ".join(rows[0]) + " |")
                    lines.append("| " + " | ".join(["---"] * col_n) + " |")
                    for r in rows[1:]:
                        lines.append("| " + " | ".join(r) + " |")
                    lines.append("")
    return "\n\n".join(lines)


def parse_pptx(path: Path) -> str:
    ns = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main"}
    blocks = []
    with zipfile.ZipFile(path) as z:
        slide_names = sorted(
            [n for n in z.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", n)],
            key=lambda s: int(re.search(r"(\d+)", Path(s).name).group(1)),
        )
        for idx, sname in enumerate(slide_names, 1):
            root = ET.fromstring(z.read(sname))
            paras = []
            for p in root.findall(".//a:p", ns):
                txt = "".join(t.text for t in p.findall(".//a:t", ns) if t.text).strip()
                if txt:
                    paras.append(txt)
            note_name = f"ppt/notesSlides/notesSlide{idx}.xml"
            notes = []
            if note_name in z.namelist():
                nroot = ET.fromstring(z.read(note_name))
                for p in nroot.findall(".//a:p", ns):
                    nt = "".join(t.text for t in p.findall(".//a:t", ns) if t.text).strip()
                    if nt and not nt.isdigit():
                        notes.append(nt)
            sec = [f"### 第 {idx} 页"]
            if paras:
                sec.append("\n".join(f"- {p}" for p in paras))
            if notes:
                sec.append("> **演讲备注**：" + " ".join(notes))
            blocks.append("\n\n".join(sec))
    return "\n\n".join(blocks)


def parse_csv(path: Path) -> str:
    text = read_text_auto(path)
    reader = list(csv.reader(io.StringIO(text)))
    if not reader:
        return ""
    col_n = max(len(r) for r in reader)
    rows = [r + [""] * (col_n - len(r)) for r in reader[:60]]
    out = [
        "| " + " | ".join(c.replace("|", "\\|") for c in rows[0]) + " |",
        "| " + " | ".join(["---"] * col_n) + " |",
    ]
    for r in rows[1:]:
        out.append("| " + " | ".join(c.replace("|", "\\|") for c in r) + " |")
    if len(reader) > 60:
        out.append(f"\n（共 {len(reader)} 行，已截取前 60 行）")
    return "\n".join(out)


def parse_xlsx(path: Path) -> str:
    ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    blocks = []
    with zipfile.ZipFile(path) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            sroot = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in sroot.findall("s:si", ns):
                shared.append("".join(t.text for t in si.findall(".//s:t", ns) if t.text))
        sheets = sorted([n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n)])
        for idx, sh in enumerate(sheets, 1):
            root = ET.fromstring(z.read(sh))
            rows = []
            for row in root.findall(".//s:sheetData/s:row", ns)[:60]:
                vals = []
                for c in row.findall("s:c", ns):
                    t = c.attrib.get("t")
                    v = c.find("s:v", ns)
                    if v is None or v.text is None:
                        vals.append("")
                    elif t == "s":
                        vals.append(shared[int(v.text)] if int(v.text) < len(shared) else "")
                    else:
                        vals.append(v.text)
                if any(vals):
                    rows.append(vals)
            if rows:
                col_n = max(len(r) for r in rows)
                rows = [r + [""] * (col_n - len(r)) for r in rows]
                md = [
                    f"### 工作表 {idx}",
                    "| " + " | ".join(c.replace("|", "\\|") for c in rows[0]) + " |",
                    "| " + " | ".join(["---"] * col_n) + " |",
                ]
                for r in rows[1:]:
                    md.append("| " + " | ".join(c.replace("|", "\\|") for c in r) + " |")
                blocks.append("\n".join(md))
    return "\n\n".join(blocks)


def parse_pdf(path: Path) -> str:
    try:
        import pypdf  # type: ignore

        reader = pypdf.PdfReader(str(path))
        pages = []
        for i, page in enumerate(reader.pages, 1):
            txt = (page.extract_text() or "").strip()
            if txt:
                pages.append(f"### 第 {i} 页\n\n{txt}")
        return "\n\n".join(pages)
    except ImportError:
        pass
    try:
        import fitz  # type: ignore

        doc = fitz.open(str(path))
        pages = []
        for i, page in enumerate(doc, 1):
            txt = page.get_text("text").strip()
            if txt:
                pages.append(f"### 第 {i} 页\n\n{txt}")
        return "\n\n".join(pages)
    except ImportError:
        return "（本机未安装 pypdf 或 PyMuPDF，请先运行 `pip install pypdf` 后重试，或将 PDF 转为 Word/Markdown）"


def parse_file(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in (".md", ".txt", ".markdown"):
        return read_text_auto(path)
    if ext in (".html", ".htm"):
        raw = read_text_auto(path)
        clean = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", raw, flags=re.S | re.I)
        clean = re.sub(r"<[^>]+>", "\n", clean)
        return re.sub(r"\n{3,}", "\n\n", clean).strip()
    if ext == ".docx":
        return parse_docx(path)
    if ext == ".pptx":
        return parse_pptx(path)
    if ext == ".csv":
        return parse_csv(path)
    if ext == ".xlsx":
        return parse_xlsx(path)
    if ext == ".pdf":
        return parse_pdf(path)
    return f"（暂不支持的文件格式：{ext}）"


def main():
    if len(sys.argv) < 2:
        print("用法：python ingest.py <输入文件或目录> [输出.md路径]")
        sys.exit(1)

    src = Path(sys.argv[1]).resolve()
    if not src.exists():
        print(f"错误：找不到路径 {src}")
        sys.exit(1)

    files = [src] if src.is_file() else sorted(
        [p for p in src.rglob("*") if p.is_file() and p.suffix.lower() in (".md", ".txt", ".docx", ".pptx", ".pdf", ".csv", ".xlsx")]
    )

    sections = [
        f"# 原始素材知识底座（由 ppt-forge ingest.py 自动解析）",
        f"- 来源：`{src}`",
        f"- 文件数：{len(files)}",
        "",
    ]

    total_chars = 0
    for f in files:
        content = parse_file(f).strip()
        total_chars += len(content)
        sections.append(f"## 来源文件：{f.name}\n\n{content}\n")

    result = "\n".join(sections)

    if len(sys.argv) >= 3:
        out_path = Path(sys.argv[2]).resolve()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(result, encoding="utf-8")
        print(f"✔ 已解析 {len(files)} 个文件（共 {total_chars} 字符）→ {out_path}")
    else:
        sys.stdout.reconfigure(encoding="utf-8")
        print(result)


if __name__ == "__main__":
    main()

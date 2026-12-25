"""把净板拆成「空底图 + 独立物件」，让照片/剪纸等在 PPTX 里能单独拖动。

用法：python -I split-plate.py <净板.png> <输出目录> <页名> [--mode=rect|key] [--t=26] [--min=0.0015] [--w=1280]
  rect：照片窗（矩形/拱形）按外接框裁成普通图片
  key ：剪纸/线稿这类印在纸上的图形，按纸色抠成透明 PNG（去纸色污染）
产物：<目录>/<页名>-bg.png（物件区域用同页干净纸纹镜像平铺补齐）
      <目录>/<页名>-o1.png …，以及 <目录>/<页名>.json（每个物件在 1280 画布上的 x,y,w,h）
"""
import sys, json, os
import numpy as np
import cv2

# 中文路径安全的读写
def imread(p, flag=cv2.IMREAD_COLOR):
    return cv2.imdecode(np.fromfile(p, np.uint8), flag)

def imwrite(p, im):
    cv2.imencode('.png', im)[1].tofile(p)

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
src, outdir, name = args
mode = opts.get('mode', 'rect')
T = float(opts.get('t', 26))
MIN = float(opts.get('min', 0.0015))
W = int(opts.get('w', 1280))
os.makedirs(outdir, exist_ok=True)

img = imread(src, cv2.IMREAD_COLOR)
sh, sw = img.shape[:2]
scale = W / sw

lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
paper = np.median(lab.reshape(-1, 3), axis=0)
paper_bgr = np.median(img.reshape(-1, 3), axis=0)
dist = np.sqrt(((cv2.GaussianBlur(lab, (5, 5), 0) - paper) ** 2).sum(axis=2))
mask = (dist > T).astype(np.uint8)
k = max(3, int(sw * 0.012))
blob = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((k, k), np.uint8))
blob = cv2.dilate(blob, np.ones((5, 5), np.uint8))
n, labels, stats, _ = cv2.connectedComponentsWithStats(blob, 8)
rects = [list(stats[i][:4]) for i in range(1, n) if stats[i][4] > MIN * sw * sh]

# 合并重叠的框
merged = True
while merged:
    merged = False
    for i in range(len(rects)):
        for j in range(i + 1, len(rects)):
            a, b = rects[i], rects[j]
            if a[0] <= b[0] + b[2] and b[0] <= a[0] + a[2] and a[1] <= b[1] + b[3] and b[1] <= a[1] + a[3]:
                x0, y0 = min(a[0], b[0]), min(a[1], b[1])
                x1, y1 = max(a[0] + a[2], b[0] + b[2]), max(a[1] + a[3], b[1] + b[3])
                rects[i] = [x0, y0, x1 - x0, y1 - y0]
                rects.pop(j)
                merged = True
                break
        if merged:
            break
rects.sort(key=lambda r: (r[1], r[0]))

# 找一块最大的干净纸面做纹理
occ = np.zeros((sh, sw), np.uint8)
for x, y, w, h in rects:
    occ[max(0, y - 8):y + h + 8, max(0, x - 8):x + w + 8] = 1
free = (1 - occ).astype(np.uint8)
dt = cv2.distanceTransform(free, cv2.DIST_L2, 5)
_, r, _, c = cv2.minMaxLoc(dt)
side = int(max(24, min(r * 1.35, 360)))
cx, cy = c
px0, py0 = max(0, cx - side // 2), max(0, cy - side // 2)
patch = img[py0:py0 + side, px0:px0 + side]
row = np.concatenate([patch, patch[:, ::-1]], axis=1)
tile = np.concatenate([row, row[::-1]], axis=0)
reps = (sh // tile.shape[0] + 2, sw // tile.shape[1] + 2, 1)
texture = np.tile(tile, reps)[:sh, :sw]

bg = img.copy()
objs = []
for i, (x, y, w, h) in enumerate(rects, 1):
    crop = img[y:y + h, x:x + w]
    if mode == 'key':
        d = dist[y:y + h, x:x + w]
        a = np.clip((d - T * 0.55) / (T * 1.6), 0, 1)
        a = cv2.GaussianBlur(a, (3, 3), 0)
        safe = np.maximum(a, 0.05)[..., None]
        rgb = (crop.astype(np.float32) - (1 - safe) * paper_bgr) / safe
        rgb = np.clip(rgb, 0, 255).astype(np.uint8)
        out = np.dstack([rgb, (a * 255).astype(np.uint8)])
    else:
        out = crop
    f = f'{name}-o{i}.png'
    imwrite(os.path.join(outdir, f), out)
    bg[y:y + h, x:x + w] = texture[y:y + h, x:x + w]
    x, y, w, h = int(x), int(y), int(w), int(h)
    objs.append({'file': f, 'x': round(x * scale), 'y': round(y * scale), 'w': round(w * scale), 'h': round(h * scale),
                 'edge': [bool(x <= 2), bool(y <= 2), bool(x + w >= sw - 2), bool(y + h >= sh - 2)]})
imwrite(os.path.join(outdir, f'{name}-bg.png'), bg)
json.dump({'paper': '#%02x%02x%02x' % tuple(int(v) for v in paper_bgr[::-1]), 'objects': objs},
          open(os.path.join(outdir, f'{name}.json'), 'w', encoding='utf8'), indent=1)
print(name, 'paper', '#%02x%02x%02x' % tuple(int(v) for v in paper_bgr[::-1]))
for o in objs:
    print(' ', o)

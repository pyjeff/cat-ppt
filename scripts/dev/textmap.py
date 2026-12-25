"""设计稿文字定位：对比「设计稿」和「无字净板」，找出被去掉的文字/图形块，输出 1280 画布坐标。

用法：python -I textmap.py <设计稿.png> <净板.png> <输出前缀> [--w=1280]
产物：<前缀>.json（每块 id、x、y、w、h、ink 颜色、行高估计）和 <前缀>.png（带编号框的标注图）
另输出 align：两图在非文字区域的平均差（>12 说明净板构图有漂移，位置要以净板为准）
"""
import sys, json
import numpy as np
import cv2

# 中文路径安全的读写
def imread(p, flag=cv2.IMREAD_COLOR):
    return cv2.imdecode(np.fromfile(p, np.uint8), flag)

def imwrite(p, im):
    cv2.imencode('.png', im)[1].tofile(p)

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
W = int(opts.get('w', 1280))
draft = imread(args[0], cv2.IMREAD_COLOR)
plate = imread(args[1], cv2.IMREAD_COLOR)
H = round(W * draft.shape[0] / draft.shape[1])
draft = cv2.resize(draft, (W, H), interpolation=cv2.INTER_AREA)
plate = cv2.resize(plate, (W, H), interpolation=cv2.INTER_AREA)

d = cv2.absdiff(cv2.GaussianBlur(draft, (3, 3), 0), cv2.GaussianBlur(plate, (3, 3), 0)).max(axis=2)
mask = (d > 60).astype(np.uint8)
mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
# 同一行的字连成一块：横向膨胀，纵向少量
lines = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_RECT, (int(opts.get('gap', 18)), 5)))
n, lab, stats, _ = cv2.connectedComponentsWithStats(lines, 8)
boxes = []
for i in range(1, n):
    x, y, w, h, area = stats[i]
    sub = mask[y:y + h, x:x + w]
    if sub.sum() < 25 or (w < 6 and h < 6):
        continue
    ys, xs = np.nonzero(sub)
    x0, y0, x1, y1 = x + xs.min(), y + ys.min(), x + xs.max() + 1, y + ys.max() + 1
    px = draft[y0:y1, x0:x1][mask[y0:y1, x0:x1] > 0]
    b, g, r = np.median(px, axis=0).astype(int)
    boxes.append({'x': int(x0), 'y': int(y0), 'w': int(x1 - x0), 'h': int(y1 - y0), 'ink': '#%02x%02x%02x' % (r, g, b)})
boxes.sort(key=lambda b: (b['y'] // 12, b['x']))
for k, b in enumerate(boxes, 1):
    b['id'] = k

keep = cv2.dilate(mask, np.ones((15, 15), np.uint8)) == 0
align = float(cv2.absdiff(draft, plate).max(axis=2)[keep].mean())

ann = draft.copy()
for b in boxes:
    cv2.rectangle(ann, (b['x'], b['y']), (b['x'] + b['w'], b['y'] + b['h']), (255, 0, 255), 1)
    cv2.putText(ann, str(b['id']), (b['x'], max(10, b['y'] - 2)), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (255, 0, 255), 1, cv2.LINE_AA)
imwrite(args[2] + '.png', ann)
json.dump({'w': W, 'h': H, 'align': round(align, 1), 'boxes': boxes}, open(args[2] + '.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(f'align={align:.1f}  boxes={len(boxes)}')
for b in boxes:
    print(f"{b['id']:>3} x{b['x']:>5} y{b['y']:>4} w{b['w']:>5} h{b['h']:>4} {b['ink']}")

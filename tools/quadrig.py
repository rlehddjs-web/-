"""Cut the side-view tiger into a quadruped rig: legF1 legF2 legB1 legB2 tail body head (+ faces from a sheet).
Coordinates below are in the original 1536x1024 source image."""
import json, os, sys
import numpy as np, cv2
from PIL import Image

D = 'puppets/tiger'
src = np.array(Image.open(f'{D}/source.png').convert('RGB'))
H, W = src.shape[:2]


def alpha_of(im, tol=12):
    lab = cv2.cvtColor(im, cv2.COLOR_RGB2LAB).astype(np.float32)
    border = np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    dist = np.linalg.norm(lab - np.median(border, 0), axis=2)
    n, lbl = cv2.connectedComponents((dist < tol).astype(np.uint8), connectivity=4)
    edge = set(np.unique(np.concatenate([lbl[0], lbl[-1], lbl[:, 0], lbl[:, -1]]))) - {0}
    a = (~np.isin(lbl, list(edge))).astype(np.uint8) * 255
    n2, l2, st, _ = cv2.connectedComponentsWithStats(a, 8)
    keep = np.zeros_like(a)
    for i in range(1, n2):
        if st[i, cv2.CC_STAT_AREA] > 150: keep[l2 == i] = 255
    return keep


A = alpha_of(src)
yy, xx = np.mgrid[0:H, 0:W]
HC, HRX, HRY = (485, 440), 285, 257
head_m = (((xx - HC[0]) / HRX) ** 2 + ((yy - HC[1]) / HRY) ** 2 <= 1) | ((yy < 300) & (xx > 280) & (xx < 760))
head_m |= (xx < 260) & (yy > 420) & (yy < 580)            # whiskers
CUT = 765
legs = {'legF1': (290, 515, (452, 725)), 'legF2': (515, 765, (668, 725)),
        'legB1': (765, 990, (905, 735)), 'legB2': (990, 1220, (1120, 705))}
tail_m = (xx > 1135) & (yy < 600)

ys, xs = np.where(A > 0)
x0, y0, x1, y1 = max(xs.min() - 6, 0), max(ys.min() - 6, 0), min(xs.max() + 7, W), min(ys.max() + 7, H)
rgba = np.dstack([src, A])
rig = {'version': 2, 'name': 'tiger', 'kind': 'quad', 'size': [int(x1 - x0), int(y1 - y0)], 'feetY': int(ys.max() - y0),
       'layers': {}, 'faces': {}}


def save(name, mask, pivot):
    m = (mask & (A > 0))
    yy_, xx_ = np.where(m)
    bx0, by0, bx1, by1 = xx_.min(), yy_.min(), xx_.max() + 1, yy_.max() + 1
    out = rgba.copy(); out[..., 3] = np.where(m, A, 0)
    Image.fromarray(out[by0:by1, bx0:bx1]).save(f'{D}/{name}.png')
    rig['layers'][name] = {'file': f'{name}.png', 'box': [int(bx0 - x0), int(by0 - y0), int(bx1 - bx0), int(by1 - by0)],
                           'pivot': [float(pivot[0] - x0), float(pivot[1] - y0)]}


for n, (a, b, piv) in legs.items():
    save(n, (xx >= a) & (xx < b) & (yy >= CUT - 45) & ~head_m & ~tail_m, piv)
save('tail', tail_m, (1150, 545))
save('head', head_m, (610, 640))
# body: everything else; under the head a flat fur fill so turning the head never shows a hole
body_m = ~head_m & ~tail_m & ~(yy >= CUT)
fill = (((xx - HC[0]) / (HRX - 18)) ** 2 + ((yy - HC[1]) / (HRY - 18)) ** 2 <= 1) & (A > 0)
body_src = rgba.copy()
body_src[fill, :3] = (245, 137, 31)
rgba_body = body_src
m = (body_m | fill) & (A > 0)
yy_, xx_ = np.where(m); bx0, by0, bx1, by1 = xx_.min(), yy_.min(), xx_.max() + 1, yy_.max() + 1
out = rgba_body.copy(); out[..., 3] = np.where(m, A, 0)
Image.fromarray(out[by0:by1, bx0:bx1]).save(f'{D}/body.png')
rig['layers']['body'] = {'file': 'body.png', 'box': [int(bx0 - x0), int(by0 - y0), int(bx1 - bx0), int(by1 - by0)],
                         'pivot': [float(800 - x0), float(ys.max() - y0)]}
rig['order'] = ['legF2', 'legB2', 'tail', 'body', 'legF1', 'legB1', 'head']
rig['head'] = {'center': [float(HC[0] - x0), float(HC[1] - y0)], 'diameter': float(2 * HRY)}


def head_geom(mask):
    """centre and size of the head ball: ignore whiskers (thin) and ears (top 22%)."""
    k = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_OPEN, np.ones((15, 15), np.uint8))
    ys_, xs_ = np.where(k > 0)
    top, bot = ys_.min(), ys_.max()
    ball = k.copy(); ball[: int(top + 0.22 * (bot - top))] = 0
    ys2, xs2 = np.where(ball > 0)
    return np.array([(xs2.min() + xs2.max()) / 2, (top + bot) / 2]), bot - top


hm = head_m & (A > 0)
c_body, h_body = head_geom(hm)
piv_rel = (np.array([610, 640]) - c_body) / h_body

# faces: 3x2 sheet
sheet = np.array(Image.open(f'{D}/emotions.png').convert('RGB'))
SA = alpha_of(sheet)
names = sys.argv[1].split(',') if len(sys.argv) > 1 else ['grumpy', 'roar', 'shocked', 'scared', 'grin', 'neutral']
os.makedirs(f'{D}/faces', exist_ok=True)
n, lbl, st, cen = cv2.connectedComponentsWithStats((SA > 0).astype(np.uint8), 8)
blobs = sorted([i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 20000], key=lambda i: (round(cen[i][1] / 300), cen[i][0]))
# whiskers may be separate small blobs: attach every blob to its nearest big head
big = {i: (lbl == i) for i in blobs}
for i in range(1, n):
    if i in big or st[i, cv2.CC_STAT_AREA] < 30: continue
    j = min(blobs, key=lambda b: np.hypot(*(cen[b] - cen[i]))); big[j] |= (lbl == i)
for name, i in zip(names, blobs):
    m = big[i]
    c, h = head_geom(m)
    ys_, xs_ = np.where(m); bx0, by0, bx1, by1 = xs_.min(), ys_.min(), xs_.max() + 1, ys_.max() + 1
    pad = 4
    bx0, by0 = max(bx0 - pad, 0), max(by0 - pad, 0)
    out = np.dstack([sheet, np.where(m, SA, 0)])[by0:by1 + pad, bx0:bx1 + pad]
    Image.fromarray(out).save(f'{D}/faces/{name}.png')
    piv = c + piv_rel * h
    rig['faces'][name] = {'file': f'faces/{name}.png', 'size': [int(out.shape[1]), int(out.shape[0])],
                          'pivot': [float(piv[0] - bx0), float(piv[1] - by0)], 'center': [float(c[0] - bx0), float(c[1] - by0)],
                          'diameter': float(h * (2 * HRY) / h_body)}
json.dump(rig, open(f'{D}/rig.json', 'w'), indent=1, default=float)
print('rig', rig['size'], 'feetY', rig['feetY'], 'faces', list(rig['faces']))

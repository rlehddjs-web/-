import sys, numpy as np, cv2
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
im = np.array(Image.open(src).convert('RGB'))
h, w = im.shape[:2]
lab = cv2.cvtColor(im, cv2.COLOR_RGB2LAB).astype(np.float32)
border = np.concatenate([lab[0], lab[-1], lab[:,0], lab[:,-1]])
bgc = np.median(border, axis=0)
dist = np.linalg.norm(lab - bgc, axis=2)
cand = (dist < 12).astype(np.uint8)
n, lbl = cv2.connectedComponents(cand, connectivity=4)
edge = set(np.unique(np.concatenate([lbl[0], lbl[-1], lbl[:,0], lbl[:,-1]]))) - {0}
bg = np.isin(lbl, list(edge))
alpha = (~bg).astype(np.uint8) * 255
# drop tiny specks
n2, l2, st, _ = cv2.connectedComponentsWithStats(alpha, 8)
keep = np.zeros_like(alpha)
for i in range(1, n2):
    if st[i, cv2.CC_STAT_AREA] > 200: keep[l2 == i] = 255
alpha = cv2.GaussianBlur(keep, (3,3), 0)
out = np.dstack([im, alpha])
ys, xs = np.where(alpha > 10)
out = out[max(ys.min()-4,0):ys.max()+5, max(xs.min()-4,0):xs.max()+5]
Image.fromarray(out).save(dst)
print('saved', out.shape, 'bg', bgc)

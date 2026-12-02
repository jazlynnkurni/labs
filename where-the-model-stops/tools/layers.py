"""Split the reference image into parallax layers.

Outputs (public/layers, all at 2x source, same canvas, aligned):
  plate.png      wall and floor, structures, hand and ink removed (inpainted)
  left.png       gamified tower (RGBA)
  center.png     middle-ground structure (RGBA)
  right.png      static structure (RGBA)
  hand.png       hand, arm and the arch it carries (RGBA)
  ink-left.png, ink-center.png, ink-right.png   floor handwriting (RGBA)
Also writes a debug overlay to argv[1] if given.
"""
import sys
import json
import numpy as np
import cv2
from PIL import Image

SRC = "assets-src/reference.webp"
OUT = "public/layers"
UP = 2  # upscale factor
PAD = 80  # source px of edge extension on every side

img = np.array(Image.open(SRC).convert("RGB"))
H, W = img.shape[:2]


def poly_mask(pts, feather=4):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 255)
    if feather:
        m = cv2.GaussianBlur(m, (0, 0), feather)
    return m


LEFT = [(0, 165), (200, 165), (205, 172), (275, 178), (272, 232), (232, 252), (238, 330),
        (292, 335), (300, 465), (298, 500), (288, 520), (292, 600), (326, 680), (322, 790),
        (306, 880), (302, 995), (0, 995)]
CENTER = [(436, 422), (668, 422), (672, 468), (788, 470), (790, 612), (842, 614), (845, 716),
          (858, 760), (872, 880), (874, 1014), (344, 1014), (344, 890), (366, 830), (368, 700),
          (384, 612), (402, 548), (436, 538)]
RIGHT = [(976, 398), (1084, 398), (1088, 356), (1238, 356), (1238, 968), (898, 968), (902, 888),
         (924, 702), (944, 690), (944, 504), (976, 498)]
ARCH = [(546, 458), (548, 362), (572, 326), (612, 304), (662, 300), (702, 314), (718, 340),
        (719, 458), (686, 458), (686, 392), (672, 366), (640, 356), (606, 366), (590, 394),
        (588, 458)]

# Hand and sleeve: warm saturated skin or dark knit, against a neutral grey wall.
hsv = cv2.cvtColor(img, cv2.COLOR_RGB2HSV)
lum = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
r, g, b = [img[:, :, i].astype(np.int16) for i in range(3)]
skin = ((r - b) > 28) & (r > 95)
dark = lum < 62
hand = ((skin | dark).astype(np.uint8)) * 255
zone = np.zeros((H, W), np.uint8)
zone[0:350, 560:W] = 255
hand = np.where(zone > 0, hand, 0).astype(np.uint8)
hand = cv2.morphologyEx(hand, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
hand = cv2.morphologyEx(hand, cv2.MORPH_CLOSE, np.ones((11, 11), np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(hand)
if n > 1:
    big = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
    hand = np.where(lab == big, 255, 0).astype(np.uint8)
# fill holes
ff = hand.copy()
cv2.floodFill(ff, np.zeros((H + 2, W + 2), np.uint8), (5, H - 5), 255)
hand = hand | (255 - ff)
hand = cv2.GaussianBlur(hand, (0, 0), 1.2)
hand = np.maximum(hand, poly_mask(ARCH, 2))

left = poly_mask(LEFT)
center = poly_mask(CENTER)
right = poly_mask(RIGHT)
# the hand sits in front of the center top
above = np.zeros((H, W), np.uint8)
above[:432] = 1
center = np.minimum(center, 255 - hand * above)  # arch footings stay with the structure

# Floor ink: dark thin strokes against the local floor tone
gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY).astype(np.float32)
bgtone = cv2.medianBlur(gray.astype(np.uint8), 31).astype(np.float32)
diff = np.clip(bgtone - gray, 0, 255)
floorzone = np.zeros((H, W), np.uint8)
floorzone[1040:1300, 40:1210] = 255
ink_a = np.clip((diff - 10) * 6, 0, 255).astype(np.uint8)
ink_a = np.where(floorzone > 0, ink_a, 0).astype(np.uint8)
ink_bin = (ink_a > 40).astype(np.uint8) * 255

# Plate: inpaint everything that moves on its own
remove = np.zeros((H, W), np.uint8)
for m in (left, center, right, hand):
    remove = np.maximum(remove, (m > 8).astype(np.uint8) * 255)
remove = cv2.dilate(remove, np.ones((15, 15), np.uint8))
remove = np.maximum(remove, cv2.dilate((hand > 8).astype(np.uint8) * 255, np.ones((41, 41), np.uint8)))
ink_dil = cv2.dilate(ink_bin, np.ones((5, 5), np.uint8))

known = remove == 0
rowfill = img.astype(np.float32).copy()
xs_all = np.arange(W)
for y in range(H):
    k = known[y]
    if k.all():
        continue
    if not k.any():
        rowfill[y] = rowfill[y - 1]
        continue
    xk = xs_all[k]
    for c in range(3):
        vals = cv2.blur(img[y:y + 1, :, c].astype(np.float32), (9, 1))[0][k]
        rowfill[y, :, c] = np.interp(xs_all, xk, vals)
rowfill = cv2.GaussianBlur(rowfill, (0, 0), sigmaX=6, sigmaY=10)
rem_soft = cv2.GaussianBlur(remove, (0, 0), 6).astype(np.float32)[..., None] / 255
plate = (img * (1 - rem_soft) + rowfill * rem_soft).astype(np.uint8)
# ink removed at full res, small strokes inpaint cleanly
plate = cv2.inpaint(plate[:, :, ::-1], ink_dil, 6, cv2.INPAINT_TELEA)[:, :, ::-1]

# Edge extension so a slightly wider camera never shows black
plate = cv2.copyMakeBorder(plate, PAD, PAD, PAD, PAD, cv2.BORDER_REPLICATE)
edge = np.ones(plate.shape[:2], np.uint8) * 255
edge[PAD:-PAD, PAD:-PAD] = 0
edge = cv2.GaussianBlur(edge, (0, 0), 20).astype(np.float32)[..., None] / 255
plate = (plate * (1 - edge) + cv2.GaussianBlur(plate, (0, 0), 18) * edge).astype(np.uint8)


def pad(a, mode=cv2.BORDER_CONSTANT):
    return cv2.copyMakeBorder(a, PAD, PAD, PAD, PAD, mode, value=0)


def up(a):
    h, w = a.shape[:2]
    return np.array(Image.fromarray(a).resize((w * UP, h * UP), Image.LANCZOS))


def sharpen(rgb):
    blur = cv2.GaussianBlur(rgb, (0, 0), 1.6)
    return cv2.addWeighted(rgb, 1.35, blur, -0.35, 0)


import os
os.makedirs(OUT, exist_ok=True)

rgb_up = sharpen(up(pad(img, cv2.BORDER_REPLICATE)))
Image.fromarray(sharpen(up(plate))).save(f"{OUT}/plate.jpg", quality=93)


def save_layer(name, mask, bbox=None):
    a = up(pad(mask))
    rgba = np.dstack([rgb_up, a])
    ys, xs = np.where(a > 2)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    Image.fromarray(rgba[y0:y1, x0:x1]).save(f"{OUT}/{name}.png", optimize=True)
    return {"x": int(x0), "y": int(y0), "w": int(x1 - x0), "h": int(y1 - y0)}


meta = {"canvas": {"w": (W + 2 * PAD) * UP, "h": (H + 2 * PAD) * UP}, "pad": PAD, "up": UP,
        "src": {"w": W, "h": H}, "layers": {}}
meta["layers"]["left"] = save_layer("left", left)
meta["layers"]["center"] = save_layer("center", center)
meta["layers"]["right"] = save_layer("right", right)
meta["layers"]["hand"] = save_layer("hand", hand)

for name, (x0, x1) in {"ink-left": (40, 372), "ink-center": (372, 772), "ink-right": (772, 1210)}.items():
    m = np.zeros((H, W), np.uint8)
    m[:, x0:x1] = ink_a[:, x0:x1]
    meta["layers"][name] = save_layer(name, m)

with open("src/layers.json", "w") as f:
    json.dump(meta, f, indent=2)

if len(sys.argv) > 1:
    dbg = img.copy().astype(np.float32)
    for m, col in ((left, (160, 60, 255)), (center, (255, 160, 0)), (right, (0, 200, 255)),
                   (hand, (255, 0, 80)), (ink_a, (0, 255, 0))):
        a = m.astype(np.float32)[..., None] / 255 * 0.45
        dbg = dbg * (1 - a) + np.array(col, np.float32) * a
    Image.fromarray(dbg.astype(np.uint8)).resize((W * 3 // 4, H * 3 // 4)).save(sys.argv[1])
    Image.fromarray(plate).resize(((W + 2 * PAD) * 3 // 4, (H + 2 * PAD) * 3 // 4)).save(
        sys.argv[1].replace(".png", "-plate.png"))
print(json.dumps(meta["layers"]))

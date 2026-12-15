"""Veste a Espressona Signora para as regras do Roblox: pele do colo, ombros, braços e pernas vira tricô e meia-calça vinho.

O Roblox recusou o retrato original (decote). Os originais ficam em art/originais; este script refaz os de art/.
Uso:  python tools/roblox/espressona.py      (precisa de numpy, pillow e opencv-python-headless)
Depois: slice_art.py, extra_art.py, icons.mjs, weapons_art.py e ui_pack.py, nessa ordem.
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ART = Path(__file__).resolve().parents[2] / 'art'
# tecido: do escuro ao claro
CLOTH = np.array([[46, 10, 26], [104, 24, 46], [140, 36, 60], [164, 50, 74]], float)


def dress(im):
    """Um quadro por vez: acha a xícara (a maior mancha creme) e troca o que é pele fora dela."""
    a = np.asarray(im).copy()
    rgb = a[..., :3].astype(float)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    solid = a[..., 3] > 40
    lum = rgb @ [0.3, 0.59, 0.11]
    sat = (r - b) / np.maximum(r, 1)
    cream = (solid & (lum > 165) & (sat < 0.31)).astype('uint8')
    n, label, stats, _ = cv2.connectedComponentsWithStats(cream, connectivity=8)
    if n < 2:
        return im
    cup = label == 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    head = np.zeros(cream.shape, 'uint8')
    cy, cx = np.nonzero(cup)
    for i in range(1, n):
        ys, xs = np.nonzero(label == i)
        if len(ys) < 12:
            continue
        if not cup[ys[0], xs[0]]:  # pedaço da alça: ao lado da xícara e acima do queixo; na dúvida, é pele
            beside = xs.mean() < cx.min() + 2 or xs.mean() > cx.max() - 2
            if not beside or ys.max() > cy.max() - 0.1 * np.ptp(cy):
                continue
        hull = cv2.convexHull(np.stack([xs, ys], 1).astype('int32'))
        cv2.fillConvexPoly(head, hull, 1)
    # a borda de baixo da xícara é sombreada e tem tom de pele: inclui o que está ligado ao casco por poucos pixels
    grow = max(3, round(np.sqrt(cup.sum()) * 0.035))
    head = cv2.dilate(head, np.ones((grow, grow), 'uint8')) > 0
    skin = solid & ~head & (r > g + 6) & (g > b) & (sat > 0.2) & (lum > 62)
    if not skin.any():
        return im
    # menos contraste que na pele: sem marcar o decote
    k = np.clip((lum[skin] - 60) / 150, 0, 1) * 0.75 + 0.2
    at = np.linspace(0, 1, len(CLOTH))
    a[skin, :3] = np.stack([np.interp(k, at, CLOTH[:, c]) for c in range(3)], 1).round().astype('uint8')
    return Image.fromarray(a, 'RGBA')


# ombros que a regra acima confunde com a xícara: quadro -> caixa (x0, y0, x1, y1)
TOUCH = {27: (184, 124, 218, 150), 45: (262, 240, 298, 264)}


def touch(im, box):
    a = np.asarray(im).copy()
    x0, y0, x1, y1 = box
    part = a[y0:y1, x0:x1]
    lum = part[..., :3] @ [0.3, 0.59, 0.11]
    skin = (part[..., 3] > 40) & (lum > 100)
    part[skin, :3] = CLOTH[3].astype('uint8')
    return Image.fromarray(a, 'RGBA')


sheet = Image.open(ART / 'originais/sprite_espressona09.png').convert('RGBA')
COLS, ROWS = 8, 9
w, h = sheet.width // COLS, sheet.height // ROWS
out = sheet.copy()
for i in range(COLS * ROWS):
    x, y = i % COLS * w, i // COLS * h
    frame = dress(sheet.crop((x, y, x + w, y + h)))
    out.paste(touch(frame, TOUCH[i]) if i in TOUCH else frame, (x, y))
out.save(ART / 'sprites/espressona09.png', optimize=True)
face = dress(Image.open(ART / 'originais/portrait_espressona09.png').convert('RGBA'))
face.crop((0, 0, face.width, round(face.height * 0.82))).save(ART / 'portraits/espressona09.png', optimize=True)
print('espressona pronta')

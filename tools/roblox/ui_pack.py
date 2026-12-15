"""Ícones do pacote "Anime Pixel Legends · Refined" (Intelfy, licença MIT) → roblox/build/images/ui_pack.png, em pixel art.

Os desenhos originais são vetores lisos; aqui viram blocos grandes, para combinar com os personagens do jogo.
Precisa de roblox/assets/ui-pack/rasters.png: os SVGs lado a lado, 256 px cada, na ordem de NAMES.
Uso:  python tools/roblox/ui_pack.py        (precisa de numpy e pillow)
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / 'roblox'
NAMES = 'play heroes bag pets guild more shop summon notification turbo checklist gift trophy gear sword'.split()
CELL, GRID, COLS, SRC = 128, 30, 5, 256
INK = (33, 16, 22)


def pixelate(im):
    im = im.crop(im.getchannel('A').getbbox())
    side = max(im.size)
    sq = Image.new('RGBA', (side, side))
    sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    a = np.asarray(sq.resize((GRID * 8, GRID * 8), Image.LANCZOS)).astype(float)
    out = np.zeros((GRID, GRID, 4), 'uint8')
    for y in range(GRID):
        for x in range(GRID):
            b = a[y * 8:y * 8 + 8, x * 8:x * 8 + 8].reshape(-1, 4)
            solid = b[b[:, 3] > 128]
            if len(solid) < 28:
                continue
            lum = solid[:, :3].sum(1)
            dark = solid[lum < 170]
            # contorno inteiro ou cor inteira: misturar os dois é o que deixa o desenho sujo
            out[y, x] = (*INK, 255) if len(dark) > len(solid) * 0.48 else (*np.median(solid[lum >= 170][:, :3], 0).round().astype(int), 255)
    rgb = Image.fromarray(out[..., :3]).quantize(20, method=Image.Quantize.MEDIANCUT, dither=0).convert('RGB')
    rgb.putalpha(Image.fromarray(out[..., 3]))
    return rgb


row = Image.open(ROOT / 'assets/ui-pack/rasters.png').convert('RGBA')
sheet = Image.new('RGBA', (COLS * CELL, -(-len(NAMES) // COLS) * CELL))
for i, name in enumerate(NAMES):
    icon = pixelate(row.crop((i * SRC, 0, (i + 1) * SRC, SRC))).resize((GRID * 4, GRID * 4), Image.NEAREST)
    sheet.paste(icon, (i % COLS * CELL + 4, i // COLS * CELL + 4))
sheet.save(ROOT / 'build/images/ui_pack.png', optimize=True)
print('ui_pack.png', sheet.size)

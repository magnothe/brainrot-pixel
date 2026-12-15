"""Imagens que a web faz por código: versão cinza dos heróis (para tingir nas variantes) e efeitos da invocação.
Rode depois do slice_art.py, que limpa a pasta.   python tools/roblox/extra_art.py"""
import math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'roblox' / 'build' / 'images'
RAINBOW = [(0xe5, 0x40, 0x3a), (0xf0, 0x8a, 0x2c), (0xf2, 0xc5, 0x31), (0x4e, 0x9a, 0x3f), (0x3f, 0xb5, 0xd8), (0x6b, 0x4b, 0xc3), (0xc6, 0x4f, 0xae)]


def gray(f):
    a = np.asarray(Image.open(f).convert('RGBA')).astype(float)
    # clareia os tons médios: a cor da variante multiplica e escurece
    lum = (a[..., :3] @ [0.3, 0.59, 0.11] / 255) ** 0.48
    out = np.dstack([lum * 255] * 3 + [a[..., 3]])
    Image.fromarray(out.round().astype('uint8'), 'RGBA').save(OUT / f'gray_{f.stem}.png')


def polar(n):
    y, x = (np.mgrid[:n, :n] + 0.5 - n / 2) / (n / 2)
    return np.hypot(x, y), np.degrees(np.arctan2(x, -y)) % 360


def save(name, rgb, alpha):
    a = np.dstack([np.broadcast_to(np.asarray(rgb, float), alpha.shape + (3,)), alpha * 255])
    Image.fromarray(a.round().astype('uint8'), 'RGBA').save(OUT / f'{name}.png')


def main():
    files = [f for f in sorted(OUT.glob('*.png')) if f.stem.startswith(('hero_', 'lite_', 'portrait_'))]
    with ProcessPoolExecutor() as ex:
        list(ex.map(gray, files))
    r, ang = polar(1024)
    # raios girando atrás da carta: somem do centro para a borda
    fade = np.clip((0.88 - r) / 0.74, 0, 1)
    edge = lambda on: np.clip(on * r * 512 * math.pi / 180 + 0.5, 0, 1)  # borda do raio suave em 1 pixel
    save('ui_rays', (255, 255, 255), fade * edge(4.5 - abs(ang % 22.5 - 4.5)))
    save('ui_rays_mythic', np.array(RAINBOW)[(ang // 30).astype(int) % 7], fade * edge(7.5 - abs(ang % 30 - 7.5)))
    r, _ = polar(256)
    save('ui_glow', (255, 255, 255), np.clip(1 - r, 0, 1) ** 1.6)
    # toalha xadrez escurecida
    tile = np.zeros((64, 64, 3))
    red, white, dark = (0xb8, 0x31, 0x2a), (0xe9, 0xdc, 0xcb), (0x7d, 0x1e, 0x19)
    tile[:32, 32:], tile[32:, 32:], tile[32:, :32], tile[:32, :32] = red, white, red, dark
    tile[np.arange(64) % 6 < 2] = tile[np.arange(64) % 6 < 2] * 0.95 + 255 * 0.05
    save('ui_cloth', tile * 0.38 + np.array([20, 8, 6]) * 0.62, np.ones((64, 64)))
    print(f'{len(files)} imagens em cinza e 4 efeitos')


if __name__ == '__main__':
    main()

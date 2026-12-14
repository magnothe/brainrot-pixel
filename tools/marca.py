"""Logo, ícone e capa do Roblox e favicon, montados com os sprites do jogo (art/) e as letras do Gemini.

Saída: art/marca/*.png (tamanho cheio, para o Roblox) e as versões da web em public/.
Uso:  python tools/marca.py
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'art'
OUT = ART / 'marca'
MAN = json.loads((ROOT / 'public/assets/manifest.json').read_text(encoding='utf8'))['characters']
INK = (36, 18, 12)
N = Image.NEAREST


def frame(sid, anim, f, k=1, flip=False, rot=0):
    """Quadro da animação, recortado no desenho e ampliado k vezes."""
    d = MAN[sid]
    w, h = d['cellW'], d['cellH']
    y = d['anims'][anim]['row'] * h
    im = Image.open(ART / 'sprites' / f'{sid}.png').convert('RGBA').crop((f * w, y, (f + 1) * w, y + h))
    im = im.crop(im.getbbox())
    im = im.resize((round(im.width * k), round(im.height * k)), N)
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    return im.rotate(rot, N, expand=True) if rot else im


def outline(im, *rings):
    """Contorno de adesivo: anéis (cor, largura) de dentro para fora."""
    pad = sum(w for _, w in rings) + 4
    base = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2))
    base.alpha_composite(im, (pad, pad))
    solid = base.getchannel('A').point(lambda a: 255 if a > 110 else 0)
    layers, grown = [], solid
    for color, w in rings:
        # cresce em passos de 4 px nas 8 direções: mantém o canto em degraus do pixel art
        for _ in range(max(1, w // 4)):
            g = grown
            for dx, dy in ((4, 0), (-4, 0), (0, 4), (0, -4)):
                g = ImageChops.lighter(g, ImageChops.offset(grown, dx, dy))
            grown = g
        layers.append((color, grown))
    out = Image.new('RGBA', base.size)
    for color, mask in reversed(layers):
        out.paste(Image.new('RGBA', base.size, color + (255,)), (0, 0), mask)
    out.alpha_composite(base)
    return out, pad


def put(canvas, im, x, y, *rings):
    """Coloca com o pé (meio da base) em x, y."""
    pad = 0
    if rings:
        im, pad = outline(im, *rings)
    canvas.alpha_composite(im, (round(x - im.width / 2), round(y - im.height + pad)))


def letters():
    """Letras do Gemini sem o fundo rosa, sem a barbatana e sem a xícara."""
    im = Image.open(OUT / 'gemini' / 'logo.png').convert('RGB')
    a = np.asarray(im).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    magenta = np.minimum(r, b) - g
    alpha = np.where(magenta > 110, 0, 255).astype('uint8')
    # sobra rosada na borda vira contorno escuro
    edge = (magenta > 45) & (alpha > 0) & (np.abs(r - b) < 70)
    a[edge] = INK
    # barbatana, água e xícara: os personagens ocupam esse lugar
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    alpha[yy < 512] = 0
    gray = (b > r - 6) & (np.abs(r - b) < 60) & (g > 60) & (xx > 700) & (xx < 1080) & (yy < 800)
    a[gray] = INK
    out = np.dstack([a.astype('uint8'), alpha])
    im = Image.fromarray(out, 'RGBA').crop((320, 480, 2420, 1220))
    # o primeiro R é refeito com o segundo, que está inteiro
    r2 = im.crop((1238, 30, 1484, 400))
    im.paste((0, 0, 0, 0), (309, 30, 555, 400))
    im.paste(r2, (309, 30))
    # a ponta do A é refeita espelhando o lado direito, que está inteiro
    half = im.crop((702, 30, 802, 119))
    im.paste((0, 0, 0, 0), (555, 30, 702, 119))
    im.paste(ImageOps.mirror(half), (602, 30))
    im.paste(im.crop((668, 112, 736, 118)).resize((68, 36), N), (668, 78))
    # topo do T, onde estava a xícara
    strip = im.crop((1966, 30, 1996, 82))
    for x in range(1836, 1966, 30):
        im.paste(strip, (x, 30))
    # buracos fechados dentro das letras ficam escuros
    solid = im.getchannel('A').point(lambda v: 255 if v else 0)
    outside = ImageOps.expand(solid, 1, 0)
    ImageDraw.floodfill(outside, (0, 0), 128)
    hole = outside.crop((1, 1, outside.width - 1, outside.height - 1)).point(lambda v: 255 if v == 0 else 0)
    im.paste(INK + (255,), (0, 0), hole)
    return im


WHITE = (255, 255, 255)
STICKER = ((INK, 8), (WHITE, 12), (INK, 8))


def logo():
    """Os personagens subindo por cima do nome."""
    c = Image.new('RGBA', (2900, 1700))
    put(c, frame('bombardiro', 'victory', 1, 2.9), 2130, 560, (INK, 8))
    put(c, frame('tungtung', 'victory', 0, 3.1), 430, 1030, (INK, 8))
    put(c, frame('ballerina07', 'victory', 1, 2.5), 1800, 1050, (INK, 8))
    c.alpha_composite(letters(), (240, 900))
    put(c, frame('tralalero', 'victory', 1, 4.0), 1090, 1040, (INK, 8))
    out, _ = outline(c, (WHITE, 14), (INK, 8))
    return out.crop(out.getbbox())


def word():
    """Só o nome, para as artes que já têm os personagens."""
    c = Image.new('RGBA', (2300, 900))
    c.alpha_composite(letters(), (100, 80))
    out, _ = outline(c, (WHITE, 14), (INK, 8))
    return out.crop(out.getbbox())


def burst(w, h, a, b, n=14, cx=0.5, cy=0.55, px=8):
    """Raios de duas cores, em blocos de px."""
    yy, xx = np.mgrid[0:h // px + 1, 0:w // px + 1]
    ang = np.arctan2(yy - h * cy / px, xx - w * cx / px)
    k = (np.floor((ang + math.pi) / (2 * math.pi) * n * 2) % 2).astype(bool)
    d = np.hypot(yy - h * cy / px, xx - w * cx / px)
    img = np.where(k[..., None], np.array(a), np.array(b)).astype(float)
    glow = np.clip(1 - d / (max(w, h) / px * 0.42), 0, 1)[..., None] ** 1.3
    img = img * (1 - glow * 0.75) + np.array((255, 250, 200)) * glow * 0.75
    return Image.fromarray(img.astype('uint8'), 'RGB').resize(((w // px + 1) * px, (h // px + 1) * px), N).crop((0, 0, w, h)).convert('RGBA')


def icon():
    """Ícone quadrado do Roblox: rostos grandes, para ler em miniatura."""
    c = burst(1024, 1024, (255, 60, 150), (255, 176, 20))
    put(c, frame('bombardiro', 'victory', 1, 2.3), 330, 360, *STICKER)
    put(c, frame('ballerina07', 'victory', 1, 2.0), 810, 610, *STICKER)
    put(c, frame('tungtung', 'victory', 0, 2.75), 220, 960, *STICKER)
    put(c, frame('tralalero', 'attack', 2, 3.2), 610, 1000, *STICKER)
    return c.convert('RGB')


def corrupt(im):
    """Mesmo roxo dos inimigos corrompidos do jogo."""
    a = np.asarray(im).astype(float)
    lum = a[..., :3].mean(-1, keepdims=True) / 255
    a[..., :3] = np.clip(lum ** 1.25 * np.array((190, 90, 255)) + np.array((26, 8, 40)), 0, 255)
    return Image.fromarray(a.astype('uint8'), 'RGBA')


def cover():
    """Capa 1920×1080 do Roblox: o time contra os corrompidos."""
    w, h = 1920, 1080
    bg = Image.open(ART / 'bg' / 'piazza_arena.jpg').convert('RGB').resize((w, h), Image.LANCZOS)
    c = bg.convert('RGBA')
    rays = burst(w, h, (255, 80, 130), (255, 190, 40), 16, 0.6, 0.72)
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).ellipse((560, 330, 1760, 1230), fill=235)
    c.paste(rays, (0, 0), mask.filter(ImageFilter.GaussianBlur(110)))
    bad = ((INK, 8), ((255, 40, 80), 8))
    for sid, anim, f, k, x, y in (('gorillo47', 'attack', 2, 1.7, 1720, 700), ('glorbo18', 'attack', 2, 1.5, 1420, 760), ('rhino23', 'attack', 2, 2.1, 1640, 1050)):
        put(c, corrupt(frame(sid, anim, f, k, flip=True)), x, y, *bad)
    put(c, frame('bombardiro', 'ultimate', 3, 1.9), 300, 640, *STICKER)
    put(c, frame('ballerina07', 'victory', 1, 1.9), 170, 1010, *STICKER)
    put(c, frame('tungtung', 'attack', 3, 1.9), 470, 1040, *STICKER)
    put(c, frame('tralalero', 'ultimate', 5, 2.9), 940, 1065, *STICKER)
    b = word()
    b = b.resize((1240, round(b.height * 1240 / b.width)), Image.LANCZOS)
    c.alpha_composite(b, (w // 2 - b.width // 2, 20))
    return c.convert('RGB')


def favicon():
    """Cabeça do Tralalero de boca aberta: simples o bastante para 16 px."""
    c = burst(512, 512, (255, 60, 150), (255, 176, 20), 6, px=16)
    head = frame('tralalero', 'attack', 2, 1)
    head = head.crop((int(head.width * 0.40), 0, head.width, int(head.height * 0.66)))
    k = 560 / head.width
    head = head.resize((560, round(head.height * k)), N)
    out, pad = outline(head, (INK, 14), (WHITE, 18))
    # o corte do pescoço sai pela borda de baixo e da esquerda
    out = out.crop((pad + 84, 0, out.width, out.height - pad))
    c.alpha_composite(out.crop((0, 0, 512, 512)), (0, max(0, 512 - out.height)))
    round_ = Image.new('L', (512, 512), 0)
    ImageDraw.Draw(round_).rounded_rectangle((0, 0, 511, 511), 96, fill=255)
    c.putalpha(round_)
    return c


if __name__ == '__main__':
    brand = logo()
    brand.save(OUT / 'logo.png')
    icon().save(OUT / 'icone_roblox.png')
    cover().save(OUT / 'capa_roblox.png')
    fav = favicon()
    fav.save(OUT / 'favicon.png')
    # versões leves da web
    web = ROOT / 'public'
    brand.resize((1000, round(brand.height * 1000 / brand.width)), Image.LANCZOS).save(web / 'logo.webp', quality=88, method=6)
    fav.resize((192, 192), Image.LANCZOS).save(web / 'favicon.png', optimize=True)
    fav.save(web / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
    # o iOS arredonda sozinho e pinta transparência de preto
    touch = Image.new('RGBA', fav.size, (255, 60, 150, 255))
    touch.alpha_composite(fav)
    touch.convert('RGB').resize((180, 180), Image.LANCZOS).save(web / 'apple-touch-icon.png', optimize=True)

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


def crowd(canvas, people, *rings):
    """people: (id, animação, quadro, escala, x, y[, espelhar]); quem vem antes fica atrás."""
    for sid, anim, f, k, x, y, *flip in people:
        put(canvas, frame(sid, anim, f, k, flip=bool(flip and flip[0])), x, y, *rings)


def logo():
    """Logo final do Gemini sem o fundo rosa; a fumaça e as bordas ficam translúcidas."""
    p = np.asarray(Image.open(OUT / 'gemini' / 'logo_final.png').convert('RGB')).astype(float)
    m = np.minimum(p[..., 0], p[..., 2]) - p[..., 1]  # 255 no fundo, perto de 0 no desenho
    alpha = np.where(m < 45, 1.0, 1 - m / 255)
    alpha[alpha < 0.12] = 0
    # desfaz a mistura com o rosa, para não sobrar contorno colorido
    a = np.maximum(alpha, 0.01)[..., None]
    rgb = np.where((m < 45)[..., None], p, (p - (1 - a) * np.array((255, 0, 255))) / a)
    out = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype('uint8'), 'RGBA')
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


# contorno do tubarão na imagem do Gemini (metade direita; a esquerda é o espelho no eixo x = 1024)
FIN = [(949, 440), (949, 389), (966, 389), (966, 339), (982, 339), (982, 309), (997, 309), (997, 274), (1014, 274),
       (1014, 244), (1044, 244), (1044, 212), (1060, 212), (1060, 196), (1099, 196), (1099, 352), (1116, 352), (1116, 440)]
HEAD = [(1140, 435), (1140, 450), (1194, 450), (1194, 466), (1226, 466), (1226, 483), (1306, 483), (1306, 500),
        (1340, 500), (1340, 516), (1356, 516), (1356, 532), (1372, 532), (1372, 564), (1388, 564), (1388, 596),
        (1404, 596), (1404, 644), (1420, 644), (1420, 694), (1436, 694), (1436, 724), (1452, 724), (1452, 756),
        (1468, 756), (1468, 788), (1484, 788), (1484, 836), (1500, 836), (1500, 990)]
BODY = [(1500, 1000), (1530, 1032), (1552, 1046), (1598, 1074), (1645, 1108), (1668, 1150), (1702, 1142),
        (1722, 1116), (1748, 1116), (1772, 1146), (1992, 1390), (1800, 1590), (1800, 1780), (1752, 1800), (1752, 2048)]


def shark(half):
    """Tubarão de olhos esbugalhados do Gemini, recortado; half é o contorno da metade direita."""
    im = Image.open(OUT / 'gemini' / 'icone_roblox.png').convert('RGBA')
    mask = Image.new('L', im.size, 0)
    d = ImageDraw.Draw(mask)
    d.polygon(half + [(2048 - x, y) for x, y in reversed(half)], fill=255)
    d.polygon(FIN, fill=255)
    im.putalpha(mask)
    return im


def scaled(im, k):
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


def icon():
    """Ícone quadrado do Roblox: a turma pulando para fora da caixa de pizza."""
    c = burst(1024, 1024, (255, 60, 150), (255, 176, 20))
    crowd(c, (
        ('la17', 'victory', 1, 0.85, 400, 290),
        ('bombardiro', 'victory', 1, 0.95, 635, 215),
        ('lirili05', 'victory', 1, 1.0, 150, 325),
        ('frigo16', 'victory', 1, 1.0, 890, 325),
        ('cappuccino08', 'victory', 1, 1.15, 790, 590),
        ('brr06', 'victory', 1, 1.25, 225, 640),
        ('tungtung', 'victory', 0, 1.3, 100, 790),
        ('chimpanzini10', 'victory', 1, 1.2, 905, 760),
    ), (INK, 8), (WHITE, 8), (INK, 4))
    body, pad = outline(scaled(shark(HEAD + BODY), 0.42), (INK, 4), (WHITE, 8), (INK, 4))
    x, y = round(512 - 1024 * 0.42) - pad, 176 - pad
    c.alpha_composite(body.crop((0, 0, body.width, 1024 - y)), (x, y))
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
    for sid, anim, f, k, x, y in (('gorillo47', 'attack', 2, 1.6, 1740, 690), ('glorbo18', 'attack', 2, 1.4, 1430, 760), ('bombombini15', 'attack', 2, 1.4, 1790, 960), ('rhino23', 'attack', 2, 1.9, 1560, 1050)):
        put(c, corrupt(frame(sid, anim, f, k, flip=True)), x, y, *bad)
    crowd(c, (
        ('lirili05', 'victory', 1, 1.5, 130, 740),
        ('bombardiro', 'ultimate', 3, 1.25, 165, 330),
        ('ballerina07', 'victory', 1, 1.4, 400, 740),
        ('cappuccino08', 'attack', 2, 1.5, 680, 780),
        ('brr06', 'victory', 1, 1.6, 170, 1050),
        ('tungtung', 'attack', 3, 1.6, 520, 1055),
        ('tralalero', 'ultimate', 5, 2.5, 960, 1065),
    ), *STICKER)
    b = word()
    b = b.resize((1240, round(b.height * 1240 / b.width)), Image.LANCZOS)
    c.alpha_composite(b, (w // 2 - b.width // 2, 20))
    return c.convert('RGB')


def rounded(c):
    mask = Image.new('L', c.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, c.width - 1, c.height - 1), 96, fill=255)
    c = c.convert('RGBA')
    c.putalpha(mask)
    return c


def favicon():
    """A turma, do Gemini."""
    im = Image.open(OUT / 'gemini' / 'favicon_final.png').convert('RGB')
    return rounded(im.resize((512, 512), Image.LANCZOS))


def favicon_small():
    """Para 16 px: só o tubarão da mesma arte, porque a turma viraria borrão."""
    im = Image.open(OUT / 'gemini' / 'favicon_final.png').convert('RGB').crop((655, 265, 1395, 1005))
    return rounded(im.resize((512, 512), Image.LANCZOS))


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
    fav.resize((48, 48), Image.LANCZOS).save(web / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)], append_images=[
        favicon_small().resize((16, 16), Image.LANCZOS), fav.resize((32, 32), Image.LANCZOS)])
    # o iOS arredonda sozinho e pinta transparência de preto
    touch = Image.new('RGBA', fav.size, (255, 60, 150, 255))
    touch.alpha_composite(fav)
    touch.convert('RGB').resize((180, 180), Image.LANCZOS).save(web / 'apple-touch-icon.png', optimize=True)

"""Desenha as telas salvas pelo teste simulado (roblox/tests/smoke.luau), para conferir a interface sem o Studio.
Uso:  python tools/roblox/shot.py PASTA     (lê PASTA/*.json e grava PASTA/*.png)
É uma aproximação: o resultado final é o do Studio."""
import json
import math
import os
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
IMAGES = ROOT / 'roblox/build/images'
WEB = ROOT / 'node_modules/@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff'
PIXEL = Path(os.environ.get('SILKSCREEN', WEB))  # a fonte de pixel (da web)
STUDIO = sorted(Path(os.environ.get('LOCALAPPDATA', '.')).glob('Roblox/Versions/*/content/fonts/FredokaOne-Regular.ttf'))


@lru_cache(64)
def art(name):
    return Image.open(IMAGES / f'{name}.png').convert('RGBA')


@lru_cache(64)
def font(size, family=''):
    """family = caminho da fonte no jogo; a redonda vem da pasta do Studio."""
    if 'Fredoka' in family and STUDIO:
        return ImageFont.truetype(str(STUDIO[0]), max(4, size))
    return ImageFont.truetype(str(PIXEL), max(4, size))


def rgba(c, t=0.0):
    return tuple(round(max(0, min(1, v)) * 255) for v in c) + (round((1 - t) * 255),)


def wrap(text, f, w):
    lines, cur = [], ''
    for word in text.split(' '):
        if cur and f.getlength(f'{cur} {word}') > w:
            lines.append(cur)
            cur = word
        else:
            cur = f'{cur} {word}'.strip()
    return [*lines, cur]


def gradient(size, g, alpha):
    """Imagem com o UIGradient (cores em linha, com rotação) na transparência dada."""
    w, h = size
    r = math.radians(g.get('rot', 0))
    dx, dy = math.cos(r), math.sin(r)
    y, x = np.mgrid[:h, :w] + 0.5
    reach = abs(dx) * w / 2 + abs(dy) * h / 2
    k = np.clip(((x - w / 2) * dx + (y - h / 2) * dy) / (2 * max(reach, 1e-6)) + 0.5, 0, 1)
    at = [p[0] for p in g['keys']]
    bands = [np.interp(k, at, [p[1][i] for p in g['keys']]) * 255 for i in range(3)]
    fade = g.get('fade') or [[0, 0], [1, 0]]
    clear = np.interp(k, [p[0] for p in fade], [p[1] for p in fade])
    return Image.fromarray(np.dstack([*bands, (1 - clear) * alpha * 255]).round().astype('uint8'), 'RGBA')


def corner(size, scale, px=0):
    mask = Image.new('L', size)
    radius = min(round(min(size) * scale + px), min(size) // 2)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=255)
    return mask


def draw(canvas, n, x0, y0, w0, h0, clip):
    if 'pos' not in n:
        return
    p, s = n['pos'], n['size']
    w, h = s[0] * w0 + s[1], s[2] * h0 + s[3]
    x = x0 + p[0] * w0 + p[1] - n['anchor'][0] * w
    y = y0 + p[2] * h0 + p[3] - n['anchor'][1] * h
    box = (round(x), round(y), round(x + w), round(y + h))
    size = (box[2] - box[0], box[3] - box[1])

    def put(layer, at):
        full = Image.new('RGBA', canvas.size)
        full.paste(layer, at)
        keep = Image.new('L', canvas.size)
        ImageDraw.Draw(keep).rectangle((clip[0], clip[1], clip[2] - 1, clip[3] - 1), fill=255)
        full.putalpha(ImageChops.multiply(full.getchannel('A'), keep))
        canvas.alpha_composite(full)

    grad = next((k for k in n['kids'] if k['class'] == 'UIGradient'), None)
    round_ = next((k['corner'] for k in n['kids'] if 'corner' in k), 0)
    round_px = next((k.get('cornerPx', 0) for k in n['kids'] if 'corner' in k), 0)
    if n['bgT'] < 1 and min(size) > 0:
        layer = Image.new('RGBA', size, rgba(n['bg'], n['bgT']))
        if grad:
            layer = ImageChops.multiply(layer, gradient(size, grad, 1))
        if round_ or round_px:
            layer.putalpha(ImageChops.multiply(layer.getchannel('A'), corner(size, round_, round_px)))
        if n['rot']:
            layer = layer.rotate(-n['rot'], expand=True, resample=Image.BICUBIC)
        put(layer, (round(x + w / 2 - layer.width / 2), round(y + h / 2 - layer.height / 2)))
    if n.get('image') and min(size) > 0 and n['imgT'] < 1:
        im = art(n['image'].removeprefix('img:'))
        if n.get('tile'):
            cell, im = im.resize((n['tile'],) * 2), Image.new('RGBA', size)
            for i in range(0, size[0], n['tile']):
                for j in range(0, size[1], n['tile']):
                    im.paste(cell, (i, j))
        rx, ry, rw, rh = n['rect']
        if rw or rh:
            im = im.crop((min(rx, rx + rw), min(ry, ry + rh), max(rx, rx + rw), max(ry, ry + rh)))
            if rw < 0:
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
            if rh < 0:
                im = im.transpose(Image.FLIP_TOP_BOTTOM)
        im = im.resize(size, Image.BILINEAR, reducing_gap=2)
        tint = Image.new('RGBA', size, rgba(n['tint'], n['imgT']))
        im = ImageChops.multiply(im, tint)
        if grad:
            im = ImageChops.multiply(im, gradient(size, grad, 1))
        if n['rot']:
            im = im.rotate(-n['rot'], expand=True)
        put(im, (round(x + w / 2 - im.width / 2), round(y + h / 2 - im.height / 2)))
    if n.get('text') and n['textT'] < 1:
        size_ = n['textSize']
        if n.get('scaled'):  # TextScaled: o maior tamanho que cabe na caixa (até o limite do UITextSizeConstraint)
            size_ = n.get('maxText') or 100
            while size_ > 6:
                f = font(round(size_ * 0.82), n.get('font', ''))
                lines = wrap(n['text'], f, w) if n['wrap'] else [n['text']]
                if max(f.getlength(line) for line in lines) <= w and len(lines) * size_ <= h:
                    break
                size_ -= 1
        f = font(round(size_ * 0.82), n.get('font', ''))  # o TextSize do Roblox conta a altura da linha
        lines = wrap(n['text'], f, w) if n['wrap'] else [n['text']]
        lh = size_
        text_grad = next((k for k in n['kids'] if k['class'] == 'UIGradient'), None)
        if text_grad:  # texto com degradê: usa a cor do meio
            mid = text_grad['keys'][len(text_grad['keys']) // 2][1]
            n = {**n, 'textC': mid}
        layer = Image.new('RGBA', canvas.size)
        d = ImageDraw.Draw(layer)
        st = next((k for k in n['kids'] if k['class'] == 'UIStroke'), None)
        for i, line in enumerate(lines):
            tw = f.getlength(line)
            tx = {'Left': x, 'Right': x + w - tw}.get(n['align'], x + (w - tw) / 2)
            ty = y + lh / 2 + i * lh if n.get('top') else y + h / 2 + (i - (len(lines) - 1) / 2) * lh
            d.text((tx, ty), line, font=f, fill=rgba(n['textC'], n['textT']), anchor='lm',
                   stroke_width=round(st['thickness']) if st else 0, stroke_fill=rgba(st['color'], n['textT']) if st else None)
        put(layer, (0, 0))
    edge = next((k for k in n['kids'] if k['class'] == 'UIStroke'), None)
    if edge and not n.get('text') and n['class'] == 'Frame':
        e = round(edge['thickness'])
        layer = Image.new('RGBA', (size[0] + 2 * e, size[1] + 2 * e))
        ImageDraw.Draw(layer).rounded_rectangle((0, 0, layer.width - 1, layer.height - 1), radius=round((min(size) + 2 * e) * round_),
                                                outline=rgba(edge['color'], edge.get('strokeT', 0)), width=e)
        put(layer, (box[0] - e, box[1] - e))
    if n['clip'] or n['class'] == 'ScrollingFrame':
        clip = (max(clip[0], box[0]), max(clip[1], box[1]), min(clip[2], box[2]), min(clip[3], box[3]))
    if clip[2] <= clip[0] or clip[3] <= clip[1]:
        return
    for k in sorted((k for k in n['kids'] if 'pos' in k), key=lambda k: k['z']):
        draw(canvas, k, x, y, w, h, clip)


for file in sorted(Path(sys.argv[1]).glob('*.json')):
    root = json.loads(file.read_text(encoding='utf8'))
    root.update(pos=[0, 0, 0, 0], anchor=[0, 0], bgT=1)
    W, H = (round(v) for v in root.get('window', (1280, 720)))
    canvas = Image.new('RGBA', (W, H), (43, 21, 18, 255))
    draw(canvas, root, (W - 1280) / 2, (H - 720) / 2, 1280, 720, (0, 0, W, H))
    if (W, H) != (1280, 720):  # onde ficam os botões do próprio Roblox
        bar = Image.new('RGBA', canvas.size)
        ImageDraw.Draw(bar).rounded_rectangle((6, 6, root['topbar'][0] - 4, root['topbar'][1] - 6), 20, fill=(20, 20, 24, 200))
        canvas.alpha_composite(bar)
    canvas.convert('RGB').save(file.with_suffix('.png'))
    print(file.stem)

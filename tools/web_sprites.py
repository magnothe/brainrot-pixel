"""Versões leves para a web: art/{sprites,portraits}/*.png → public/assets/{sprites,portraits}/*.webp.

Os fundos (art/bg/*.jpg) saem no tamanho original em public/assets/bg/. Só eles: python tools/web_sprites.py bg

Os PNGs de art/ nunca são alterados (são a fonte para o Roblox).
Uso:  python tools/web_sprites.py [id ...]
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'art'
OUT = ROOT / 'public' / 'assets'


def convert(src):
    dst = OUT / src.parent.name / f'{src.stem}.webp'
    dst.parent.mkdir(parents=True, exist_ok=True)
    # transparência sem perda; cor em qualidade 90 (a diferença não aparece a olho nu)
    Image.open(src).convert('RGBA').save(dst, 'WEBP', quality=90, alpha_quality=100, method=6, use_sharp_yuv=True)
    return src.stat().st_size, dst.stat().st_size


# (onde o chão começa, quanto subir), em pixels de 1280×720
GROUND = {'piazza_arena': (488, 78), 'piazza_cappuccino': (490, 72)}


def scene(f):
    """Fundo no tamanho original; nas praças, sobe a cena e estica o chão, para a fila de trás não pisar na parede."""
    im = Image.open(f).convert('RGB')
    w, h = im.size
    if f.stem in GROUND:
        y, up = (round(v * h / 720) for v in GROUND[f.stem])
        floor = im.crop((0, y, w, h)).resize((w, h - y + up), Image.LANCZOS)
        im.paste(im.crop((0, up, w, y)), (0, 0))
        im.paste(floor, (0, y - up))
    return im


def build_bg():
    (OUT / 'bg').mkdir(parents=True, exist_ok=True)
    for f in sorted((ART / 'bg').glob('*.jpg')):
        scene(f).save(OUT / 'bg' / f'{f.stem}.webp', 'WEBP', quality=94, method=6, use_sharp_yuv=True)


def build(ids=()):
    files = [f for d in ('sprites', 'portraits') for f in sorted((ART / d).glob('*.png')) if not ids or f.stem in ids]
    if len(files) <= 2:
        sizes = [convert(f) for f in files]
    else:
        with ProcessPoolExecutor() as ex:
            sizes = list(ex.map(convert, files))
    print(f'{len(files)} arquivos: {sum(a for a, _ in sizes) / 1e6:.1f} MB -> {sum(b for _, b in sizes) / 1e6:.1f} MB')


def build_skins():
    """As medidas das skins (art/skins/manifest.json) vão para a parte "skins" do manifest da web."""
    src = ART / 'skins' / 'manifest.json'
    if not src.exists():
        return
    path = OUT / 'manifest.json'
    manifest = json.loads(path.read_text(encoding='utf8'))
    manifest['skins'] = dict(sorted(json.loads(src.read_text(encoding='utf8')).items()))
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf8')


if __name__ == '__main__':
    if sys.argv[1:] != ['bg']:
        build(sys.argv[1:])
        build_skins()
    if not sys.argv[1:] or sys.argv[1:] == ['bg']:
        build_bg()

"""Imagens das skins para a web, em public/assets, a partir da arte original (que mora no projeto do Roblox).

    python tools/web_skins.py                      # procura a pasta art/ aqui e em ../brainrot-pixel-roblox
    python tools/web_skins.py C:/caminho/para/art

De cada skin saem três arquivos:
  skins/<id>.webp      desenho grande, do corpo.png: é o que aparece com a skin parada (loja, cartas, Heróis)
  sprites/<id>.webp    folha de animação da batalha, com o contorno limpo e mais nítida
  portraits/<id>.webp  retrato da carta
No manifest, "art" aponta para o desenho grande e "smooth" manda reduzir com suavização: as skins têm
detalhe fino demais para o corte seco de pixels usado nos outros heróis. Requer: pip install pillow numpy
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

import build_sprite

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'assets'
PLACES = [ROOT / 'art', ROOT.parent / 'brainrot-pixel-roblox' / 'art', ROOT.parent / 'brainrot-pixel-roblox' / 'brainrot-pixel-roblox' / 'art']
MAX_W, MAX_H = 900, 720  # desenho grande: sobra para a loja em tela cheia


def save(im, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, 'WEBP', quality=95, alpha_quality=100, method=6, use_sharp_yuv=True)
    return path.stat().st_size


def big(path):
    a = build_sprite.load_sheet(path)
    im = Image.fromarray(build_sprite.crop(a, (0, 0, a.shape[1], a.shape[0])))
    k = min(MAX_W / im.width, MAX_H / im.height, 1)
    return im.convert('RGBa').resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).convert('RGBA')


def outline(im):
    """A borda da folha guarda um resto da cor do fundo (verde, azul): troca pela cor de dentro, mais escura."""
    a = np.array(im).astype(np.float32)
    on = a[..., 3] > 0
    pad = np.pad(on, 1)
    inner = on & pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
    total, n = np.zeros_like(a[..., :3]), np.zeros(on.shape, np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            ok = np.roll(inner, (dy, dx), (0, 1))
            total += np.roll(a[..., :3], (dy, dx), (0, 1)) * ok[..., None]
            n += ok
    edge = on & ~inner & (n > 0)
    a[edge, :3] = total[edge] / n[edge][:, None] * 0.62
    return Image.fromarray(a.round().astype(np.uint8), 'RGBA')


def sharpen(im):
    """Realça sem criar halo na borda: o fundo transparente recebe antes a cor média do desenho em volta."""
    soft = im.convert('RGBa').filter(ImageFilter.GaussianBlur(3)).convert('RGBA')
    soft.putalpha(255)
    soft.alpha_composite(im)
    rgb = soft.convert('RGB').filter(ImageFilter.UnsharpMask(1.2, 110, 2))
    rgb.putalpha(im.getchannel('A'))
    return rgb


def main():
    art = Path(sys.argv[1]) if sys.argv[1:] else next((p for p in PLACES if (p / 'skins' / 'manifest.json').exists()), None)
    if not art:
        sys.exit('Não achei a arte das skins. Passe a pasta art/ do projeto do Roblox.')
    path = OUT / 'manifest.json'
    manifest = json.loads(path.read_text(encoding='utf8'))
    for sid, entry in sorted(json.loads((art / 'skins' / 'manifest.json').read_text(encoding='utf8')).items()):
        sizes = [
            save(big(art / 'skins' / sid / 'corpo.png'), OUT / 'skins' / f'{sid}.webp'),
            save(sharpen(outline(Image.open(art / 'sprites' / f'{sid}.png').convert('RGBA'))), OUT / 'sprites' / f'{sid}.webp'),
            save(Image.open(art / 'portraits' / f'{sid}.png').convert('RGBA'), OUT / 'portraits' / f'{sid}.webp'),
        ]
        manifest['skins'][sid] = {**entry, 'art': f'skins/{sid}.webp', 'smooth': True}
        print(sid, 'KB (desenho, folha, retrato):', [round(s / 1000) for s in sizes])
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf8')


if __name__ == '__main__':
    main()

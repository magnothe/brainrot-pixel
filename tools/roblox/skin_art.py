"""Monta as skins feitas no Gemini. As imagens de cada uma ficam em art/skins/<id>/ (veja art/skins/LEIA-ME.md).

    python tools/roblox/skin_art.py                  # todas as que têm as 5 imagens
    python tools/roblox/skin_art.py skin_tungtung    # só uma

Grava art/sprites/<id>.png, art/portraits/<id>.png e art/skins/manifest.json. Depois rode o slice_art.py.
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
import build_sprite  # noqa: E402

SKINS = ROOT / 'art' / 'skins'
OUT = SKINS / 'manifest.json'
PARTS = ['move', 'fight', 'react', 'spawn', 'retrato']
# animação, imagem, linha, quadros por segundo, repete, quadros pedidos no prompt
ANIMS = [('idle', 'move', 0, 6, True, 6), ('walk', 'move', 1, 10, True, 6),
         ('attack', 'fight', 0, 12, False, 6), ('ultimate', 'fight', 1, 12, False, 8),
         ('hurt', 'react', 0, 12, False, 3), ('death', 'react', 1, 10, False, 6), ('victory', 'react', 2, 6, True, 2),
         ('summon', 'spawn', 0, 10, False, 6), ('stun', 'spawn', 1, 8, True, 4)]
TALLER = 1.08  # coroa, chifre e capacete deixam a skin um pouco mais alta que o herói


def hero_height(hero):
    d = json.loads((ROOT / 'public/assets/manifest.json').read_text(encoding='utf8'))['characters'][hero]
    y = d['anims']['idle']['row'] * d['cellH']
    box = Image.open(ROOT / 'art' / 'sprites' / f'{hero}.png').convert('RGBA').crop((0, y, d['cellW'], y + d['cellH'])).getbbox()
    return box[3] - box[1]


def check(files):
    """Confere linhas e quadros de cada folha antes de montar. Devolve a lista de problemas."""
    bad = []
    for part in PARTS[:4]:
        rows = [len(r) for r in build_sprite.bands_and_frames(build_sprite.load_sheet(files[part]))]
        want = [a[5] for a in ANIMS if a[1] == part]
        if rows != want:
            bad.append(f'{files[part].name}: achei {rows} quadros por linha e o certo é {want}')
    return bad


def build(skin):
    folder = SKINS / skin['id']
    files = {p: folder / f'{p}.png' for p in PARTS}
    missing = [f.name for f in files.values() if not f.exists()]
    if missing:
        return None, [f'falta {", ".join(missing)}']
    bad = check(files)
    if bad:
        return None, bad
    return build_sprite.build({
        'id': skin['id'], 'web': False, 'standH': round(hero_height(skin['hero']) * TALLER),
        'images': {p: str(files[p]) for p in PARTS},
        'stand': {'move': [0, 0], 'fight': [0, 0], 'react': [2, 0], 'spawn': [0, 5], 'retrato': [0, 0]},
        'anims': [list(a[:5]) for a in ANIMS], 'portrait': ['retrato', 0, 0],
    }), []


def main():
    only = sys.argv[1:]
    done = json.loads(OUT.read_text(encoding='utf8')) if OUT.exists() else {}
    for skin in json.loads((ROOT / 'src/core/data/skins.json').read_text(encoding='utf8'))['list']:
        if only and skin['id'] not in only:
            continue
        entry, bad = build(skin)
        if entry:
            done[skin['id']] = entry
            print(f'PRONTA  {skin["name"]}')
        else:
            print(f'FALTA   {skin["name"]}: ' + '; '.join(bad))
    if done:
        OUT.write_text(json.dumps(done, indent=1), encoding='utf8', newline='\n')


if __name__ == '__main__':
    main()

"""Ícones do pacote "Steal with Spider Arms · Refined" e da tela "Daily Rewards" (Intelfy) → roblox/build/images/ui_modern.png.

Desenhos próprios da Intelfy, inspirados no jogo; não são arte oficial dele. Ficam lisos (estilo Refinado), 256 px cada,
em 4 colunas, na ordem de NAMES. Desenha com o Chrome sem janela, para os degradês saírem iguais aos do vetor.
Uso:  python tools/roblox/ui_modern.py
"""
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / 'roblox'
SRC = ROOT / 'assets' / 'ui-modern'
OUT = ROOT / 'build' / 'images' / 'ui_modern.png'
NAMES = 'present basket book calendar legs flame glint stripes'.split()
CELL, COLS, PAD = 256, 4, 12
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'


def main():
    rows = (len(NAMES) + COLS - 1) // COLS
    w, h = CELL * COLS, CELL * rows
    cells = ''.join(
        f'<div style="position:absolute;left:{i % COLS * CELL + PAD}px;top:{i // COLS * CELL + PAD}px;'
        f'width:{CELL - 2 * PAD}px;height:{CELL - 2 * PAD}px;display:flex;align-items:center;justify-content:center">'
        f'<img src="{(SRC / (n + ".svg")).as_uri()}" style="width:100%;height:100%;object-fit:{"fill" if n == "stripes" else "contain"}"></div>'
        for i, n in enumerate(NAMES))
    html = f'<html><body style="margin:0;background:transparent;width:{w}px;height:{h}px">{cells}</body></html>'
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / 'sheet.html'
        page.write_text(html, encoding='utf8')
        shot = Path(tmp) / 'sheet.png'
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
                        '--default-background-color=00000000', f'--window-size={w},{h}', f'--screenshot={shot}',
                        page.as_uri()], check=True, capture_output=True, timeout=60)
        im = Image.open(shot).convert('RGBA').crop((0, 0, w, h))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    im.save(OUT)
    print(f'{OUT.name}: {len(NAMES)} ícones, {w}×{h}')


if __name__ == '__main__':
    main()

"""Prepara as skins para o Gemini: uma folha-modelo e um prompt único por brainrot.

    python tools/roblox/skin_prompts.py

Lê art/skins/visuais.txt. Grava art/skins/modelos/<brainrot>.png (a folha original com espaço entre os bonecos e fundo
de uma cor só; não vai para o GitHub) e art/skins/prompts.html, a página com os botões de copiar.
"""
import base64
import html
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent.parent
SKINS = ROOT / 'art' / 'skins'
CHARS = json.loads((ROOT / 'public/assets/manifest.json').read_text(encoding='utf8'))['characters']
ORDER = ['idle', 'walk', 'attack', 'ultimate', 'hurt', 'death', 'victory', 'summon', 'stun']
TEXT = {'idle': 'parado, respirando', 'walk': 'andando', 'attack': 'ataque', 'ultimate': 'golpe especial, o mais épico',
        'hurt': 'levando um golpe', 'death': 'caindo derrotado, sem sangue', 'victory': 'comemorando',
        'summon': 'surgindo do chão, primeiro como sombra escura e depois inteiro', 'stun': 'atordoado'}
FILL = {'summon': 6, 'stun': 4}  # quem não tem a animação recebe o quadro parado, para o Gemini criar a pose
BACK = {'verde': ('verde puro #00FF00', (0, 255, 0)), 'magenta': ('magenta puro #FF00FF', (255, 0, 255)),
        'azul': ('azul puro #0000FF', (0, 0, 255))}
COLS, ROWS = 8, len(ORDER)
RATIOS = {'1:1': 1, '5:4': 1.25, '4:3': 4 / 3, '3:2': 1.5, '16:9': 16 / 9}
SIZE = 3072  # largura da folha-modelo


def looks():
    out = []
    for line in (SKINS / 'visuais.txt').read_text(encoding='utf8').splitlines():
        if line.strip() and not line.startswith('#'):
            sid, hero, name, back, parts = [p.strip() for p in line.split('|')]
            out.append({'id': sid, 'hero': hero, 'name': name, 'back': back, 'parts': [p.strip() for p in parts.split(';')]})
    return out


def counts(hero):
    """Quadros de cada linha da folha completa."""
    anims, missing = CHARS[hero]['anims'], CHARS[hero].get('missing') or []
    return [FILL[a] if a in missing or a not in anims else anims[a]['frames'] for a in ORDER]


def frames(hero):
    d = CHARS[hero]
    sheet = Image.open(ROOT / 'art' / 'sprites' / f'{hero}.png').convert('RGBA')
    w, h = d['cellW'], d['cellH']
    have = [a for a in ORDER if a in d['anims'] and a not in (d.get('missing') or [])]
    rows = []
    for a, n in zip(ORDER, counts(hero)):
        src = d['anims'][a] if a in have else d['anims']['idle']
        rows.append([sheet.crop((i % src['frames'] * w, src['row'] * h, (i % src['frames'] + 1) * w, (src['row'] + 1) * h))
                     for i in range(n)])
    return rows


def ratio(hero):
    d = CHARS[hero]
    want = d['cellW'] * 1.12 * COLS / (d['cellH'] * 1.16 * ROWS)
    return min((r for r in RATIOS if RATIOS[r] >= want * 0.97), key=lambda r: RATIOS[r], default='16:9')


def model(look):
    hero = look['hero']
    W, H = SIZE, round(SIZE / RATIOS[ratio(hero)])
    cw, ch = W / COLS, H / ROWS
    rows = frames(hero)
    boxes = [f.getbbox() for r in rows for f in r if f.getbbox()]
    x0, y0, x1, y1 = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    k = min(cw * 0.86 / (x1 - x0), ch * 0.84 / (y1 - y0))
    out = Image.new('RGBA', (W, H), BACK[look['back']][1] + (255,))
    for r, row in enumerate(rows):
        for c, f in enumerate(row):
            f = f.crop((x0, y0, x1, y1))
            f = f.resize((round(f.width * k), round(f.height * k)), Image.NEAREST)
            out.alpha_composite(f, (round(c * cw + (cw - f.width) / 2), round(r * ch + ch * 0.93 - f.height)))
    out.convert('RGB').save(SKINS / 'modelos' / f'{hero}.png', optimize=True)
    return hero


def prompt(look):
    hero, back = look['hero'], BACK[look['back']][0]
    n = counts(hero)
    has_look = (SKINS / look['id'] / 'corpo.png').exists()
    out = [f'A PRIMEIRA imagem anexa é a folha de animação do meu personagem de jogo, {CHARS[hero]["name"]}: {ROWS} linhas, {sum(n)} quadros.']
    if has_look:
        out[0] += ' A SEGUNDA imagem é o visual novo dele, já aprovado.'
    out += ['', 'Refaça a folha INTEIRA em UMA imagem só, com a skin abaixo em todos os quadros. É uma repintura: cada quadro continua na '
            'mesma posição da folha, com o mesmo tamanho e a mesma pose. Não junte, não pule e não invente quadros.',
            '', f'SKIN LENDÁRIA: {look["name"].upper()}']
    out += [f'- {p[0].upper()}{p[1:]}.' for p in look['parts']]
    if has_look:
        out.append('- Copie corpo, rosto, cores e acessórios da SEGUNDA imagem com exatidão. O fundo dela não importa.')
        out.append('- Use a PRIMEIRA só para a posição, a ação e o número de quadros. Se o corpo novo for diferente do antigo, '
                   'adapte as poses para ele.')
    else:
        out.append('- O corpo, as proporções e a silhueta continuam os mesmos: tem que dar para reconhecer quem é na hora.')
    out += ['', 'LINHAS, de cima para baixo, com o número exato de quadros:']
    out += [f'{i + 1}. {n[i]} quadros: {TEXT[a]}.' for i, a in enumerate(ORDER)]
    lost = [i + 1 for i, a in enumerate(ORDER) if a in (CHARS[hero].get('missing') or [])]
    if lost:
        out.append(f'Nas linhas {" e ".join(map(str, lost))} a folha anexa repete o personagem parado: crie você as poses dessas animações.')
    out += ['', 'REGRAS:',
            '- O personagem é idêntico em todos os quadros: mesmas cores, mesmo tamanho e a roupa COMPLETA, com todos os acessórios. Vale para as '
            f'{ROWS} linhas, inclusive parado, andando e caindo: nunca volte ao visual antigo.',
            '- Pixel art detalhada, contorno escuro, sombras marcadas, sempre virado para a DIREITA.',
            '- Espaço vazio em volta de cada quadro. Nada encosta no vizinho: nem capa, nem chifre, nem arma, nem cauda.',
            '- Efeitos pequenos, grudados no corpo e com borda dura. Nenhum pedaço solto, nenhuma partícula, nenhum brilho borrado.',
            f'- Fundo liso {back} em toda a imagem, sem chão, sombra, grade, texto, números ou logotipos. Essa cor não aparece no personagem.',
            f'- Proporção {ratio(hero)}, na maior resolução possível.']
    return '\n'.join(out)


def repair(look):
    """Mensagem para mandar na mesma conversa quando a folha vier errada."""
    n, back = counts(look['hero']), BACK[look['back']][0]
    return '\n'.join([
        'A folha que você acabou de fazer tem erros. Compare com as imagens que anexei e refaça a folha INTEIRA, em UMA imagem só, corrigindo tudo isto:',
        '', f'1. São exatamente {ROWS} linhas. Quadros por linha, de cima para baixo: {", ".join(map(str, n))}. Conte antes de terminar.',
        '2. Cada quadro fica na mesma posição e com a mesma ação da PRIMEIRA imagem. Nenhum quadro repetido no lugar de outro.',
        '3. O personagem é idêntico à SEGUNDA imagem em todos os quadros: mesmo corpo, rosto, cores e tamanho, com a roupa COMPLETA e todos os acessórios. '
        'Confira as linhas 1, 2 e 6, onde eles costumam sumir.',
        '4. Sempre virado para a DIREITA e inteiro, sem partes cortadas.',
        '5. Espaço vazio em volta de cada quadro. Se algum encostar no vizinho, desenhe todos um pouco menores.',
        '6. Nenhum pedaço solto, partícula, rastro ou brilho borrado. Efeitos só grudados no corpo, com borda dura.',
        f'7. Fundo liso {back} em toda a imagem, sem chão, sombra, grade, texto, números ou logotipos.',
        '8. Pixel art nítida, com contorno escuro, na maior resolução possível.'])


BODY = {
    'skin_tralalero': 'O corpo tem que ser o da PRIMEIRA imagem: um tubarão deitado na horizontal, sem braços e sem mãos, com as nadadeiras, '
                      'a cauda atrás e as três pernas embaixo. Mantenha a pele azul-escura com rachaduras ciano, a coroa de ouro, a armadura '
                      'preta e dourada, agora nas costas e nas nadadeiras, a capa curta e os três tênis pretos lisos com sola ciano.',
    'skin_cappuccino': 'O corpo tem que ser o da PRIMEIRA imagem: o copo de café é o corpo inteiro, largo e grande, com os olhos no meio e '
                       'braços e pernas finos e curtos saindo direto dele. Não existe tronco humano embaixo do copo. Mantenha o copo roxo com '
                       'rachaduras violeta, a tampa preta com a máscara de oni, a máscara de ninja, o cachecol, o manto curto e as duas katanas '
                       'de energia violeta.',
}


def fix_body(look):
    return '\n'.join([
        'A PRIMEIRA imagem é o meu personagem original. A SEGUNDA é a skin nova dele, que ficou com o corpo errado.', '',
        'Refaça a skin da SEGUNDA imagem no corpo certo. ' + BODY[look['id']], '',
        'Desenhe uma imagem só: corpo inteiro, parado, virado para a DIREITA, centralizado, com espaço em volta, no mesmo pixel art com contorno '
        f'escuro. Fundo liso {BACK[look["back"]][0]}, sem chão, sombra, texto, logotipo, brilho borrado ou partículas soltas.'])


PAGE = '''<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Prompts das skins</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;margin:0 auto;max-width:1100px;padding:24px;background:#fff8ea;color:#2a1a12}
h1{margin:0 0 8px}ol{margin:0 0 24px;padding-left:22px}code{background:#f0e0c0;padding:1px 5px;border-radius:4px}
input{font:inherit;width:100%;box-sizing:border-box;padding:10px 12px;border:2px solid #2a1a12;border-radius:8px;margin-bottom:20px;background:#fff}
article{display:grid;grid-template-columns:220px 1fr;gap:20px;padding:20px 0;border-top:2px solid #e0c89a}
article[hidden]{display:none}img{width:100%;display:block;border:2px solid #2a1a12;border-radius:6px}h2{font-size:20px;margin:0}
p{margin:4px 0 12px}pre{white-space:pre-wrap;font:13px/1.5 ui-monospace,Consolas,monospace;background:#fff;padding:14px;border-radius:8px;max-height:220px;overflow:auto;margin:12px 0 0}
button{font:inherit;font-weight:600;padding:10px 18px;border:0;border-radius:8px;background:#b8502a;color:#fff;cursor:pointer}
button.ok{background:#3a8a3a}small{display:block;margin:2px 0 10px}
@media(max-width:700px){article{grid-template-columns:1fr}}
</style>
<h1>Prompts das skins</h1>
<ol><li>Abra uma conversa nova no Gemini e anexe a imagem do brainrot (arraste daqui, ou botão direito e <b>Copiar imagem</b>). Se houver duas, anexe as duas, nesta ordem.</li>
<li>Copie o prompt, cole e envie.</li>
<li>Salve o resultado como <code>tudo.png</code> na pasta indicada, ou cole no chat do Claude.</li></ol>
<input id="q" placeholder="Procurar brainrot ou skin" aria-label="Procurar brainrot ou skin">
%s
<script>
for (const b of document.querySelectorAll('button')) b.onclick = async () => {
  const pre = b.closest('article').querySelector('pre');
  try { await navigator.clipboard.writeText(pre.textContent); }
  catch { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); s.removeAllRanges(); }
  b.textContent = 'Copiado'; b.className = 'ok'; setTimeout(() => { b.textContent = 'Copiar prompt'; b.className = ''; }, 1500);
};
q.oninput = () => { for (const a of document.querySelectorAll('article')) a.hidden = !a.dataset.k.includes(q.value.toLowerCase()); };
</script></html>
'''


ANIMATE = '''<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Animar as skins prontas</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;margin:0 auto;max-width:1100px;padding:24px;background:#fff8ea;color:#2a1a12}
h1{margin:0 0 8px}h2{font-size:24px;margin:0 0 12px}h3{font-size:17px;margin:20px 0 6px}ol{margin:0 0 16px;padding-left:22px}
section{padding:28px 0;border-top:3px solid #2a1a12}code{background:#f0e0c0;padding:1px 5px;border-radius:4px}
.fotos{display:flex;gap:20px;flex-wrap:wrap}figure{margin:0;width:340px;max-width:100%%}figure img{width:100%%;height:340px;object-fit:contain;display:block;border:2px solid #2a1a12;border-radius:6px;background:#fff}
figcaption{margin:6px 0 8px;font-weight:600}pre{white-space:pre-wrap;font:13px/1.5 ui-monospace,Consolas,monospace;background:#fff;padding:14px;border-radius:8px;max-height:200px;overflow:auto;margin:8px 0 0}
button{font:inherit;font-weight:600;padding:9px 16px;border:0;border-radius:8px;background:#b8502a;color:#fff;cursor:pointer}button.ok{background:#2f7d32}p{margin:0 0 8px}
</style>
<h1>Animar as skins prontas</h1>
<ol><li>Abra uma conversa nova no Gemini. Copie a <b>foto 1</b> e cole lá (Ctrl+V). Depois a <b>foto 2</b>.</li>
<li>Copie o <b>prompt da animação</b>, cole e envie.</li>
<li>Se a folha vier com erro, mande o <b>prompt de conserto</b> na mesma conversa.</li>
<li>Cole o resultado no chat do Claude, ou salve como <code>tudo.png</code> na pasta da skin.</li></ol>
%s
<script>
const done = (b, t) => { const o = b.dataset.t ??= b.textContent; b.textContent = t; b.className = 'ok'; setTimeout(() => { b.textContent = o; b.className = ''; }, 1800); };
for (const b of document.querySelectorAll('[data-foto]')) b.onclick = async () => {
  const img = b.closest('figure').querySelector('img');
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': fetch(img.src).then((r) => r.blob()) })]); done(b, 'Foto copiada'); }
  catch { done(b, 'Use o botão direito: Copiar imagem'); }
};
for (const b of document.querySelectorAll('[data-texto]')) b.onclick = async () => {
  const pre = b.nextElementSibling;
  try { await navigator.clipboard.writeText(pre.textContent); }
  catch { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); s.removeAllRanges(); }
  done(b, 'Prompt copiado');
};
</script></html>
'''


def animate_page(all_):
    """Só as skins que já têm o visual. As fotos vão dentro da página, porque o navegador não deixa copiar arquivo solto."""
    def photo(path, title):
        data = base64.b64encode(path.read_bytes()).decode()
        return (f'<figure><img src="data:image/png;base64,{data}" alt="{html.escape(title)}"><figcaption>{html.escape(title)}</figcaption>'
                '<button data-foto>Copiar foto</button></figure>')

    def text(title, note, body):
        return f'<h3>{title}</h3><p>{note}</p><button data-texto>Copiar prompt</button><pre>{html.escape(body)}</pre>'

    out = []
    for x in all_:
        body = SKINS / x['id'] / 'corpo.png'
        if not body.exists():
            continue
        part = (f'<section id="{x["id"]}"><h2>{html.escape(x["name"])}</h2><div class="fotos">'
                + photo(SKINS / 'modelos' / f'{x["hero"]}.png', 'Foto 1: animações do original') + photo(body, 'Foto 2: a skin') + '</div>'
                + text('Prompt da animação', 'Com as fotos 1 e 2 anexadas.', prompt(x))
                + text('Prompt de conserto', 'Na mesma conversa, se a folha vier errada.', repair(x)))
        if x['id'] in BODY:
            part += text('Opcional: deixar o corpo igual ao original', 'Em outra conversa, com as fotos 1 e 2. A imagem que sair vira a nova foto 2.',
                         fix_body(x))
        out.append(part + '</section>')
    (SKINS / 'animar.html').write_text(ANIMATE.replace('%%', '%').replace('%s', '\n'.join(out), 1), encoding='utf8', newline='\n')
    print(f'{len(out)} skins prontas para animar em {SKINS / "animar.html"}')


def main():
    (SKINS / 'modelos').mkdir(parents=True, exist_ok=True)
    (SKINS / '.gitignore').write_text('modelos/\nanimar.html\n', encoding='utf8')
    all_ = looks()
    assert sorted(x['hero'] for x in all_) == sorted(CHARS), 'visuais.txt precisa ter cada brainrot uma vez'
    with ProcessPoolExecutor() as ex:
        list(ex.map(model, all_))
    cards = []
    for x in all_:
        name = CHARS[x['hero']]['name']
        imgs = f'<img loading="lazy" src="modelos/{x["hero"]}.png" alt="Folha de {name}"><small>1ª: modelos/{x["hero"]}.png</small>'
        if (SKINS / x['id'] / 'corpo.png').exists():
            imgs += f'<img loading="lazy" src="{x["id"]}/corpo.png" alt="Visual novo"><small>2ª: {x["id"]}/corpo.png</small>'
        cards.append(f'<article data-k="{html.escape((name + " " + x["name"]).lower())}"><div>{imgs}</div><div><h2>{html.escape(x["name"])}</h2>'
                     f'<p>{html.escape(name)}. Salvar em <code>art/skins/{x["id"]}/tudo.png</code></p><button>Copiar prompt</button>'
                     f'<pre>{html.escape(prompt(x))}</pre></div></article>')
    (SKINS / 'prompts.html').write_text(PAGE.replace('%s', '\n'.join(cards), 1), encoding='utf8', newline='\n')
    animate_page(all_)
    print(f'{len(all_)} prompts em {SKINS / "prompts.html"}')


if __name__ == '__main__':
    main()

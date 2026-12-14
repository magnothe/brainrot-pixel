"""Envia as imagens de roblox/build/images para a sua conta do Roblox (Open Cloud) e anota os IDs.

Só envia o que é novo ou mudou; pode parar e rodar de novo. Chave e usuário ficam em roblox/.env.
Uso:  python tools/roblox/upload_art.py --teste    (só mostra o que faria)
      python tools/roblox/upload_art.py --max 1    (envia uma imagem, para conferir a chave)
      python tools/roblox/upload_art.py            (envia tudo)
"""
import argparse
import hashlib
import json
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'roblox'
IMAGES = ROOT / 'build' / 'images'
IDS = ROOT / 'assets' / 'image-ids.json'
LUAU = ROOT / 'src' / 'shared' / 'Data' / 'ImageIds.luau'
API = 'https://apis.roblox.com/assets/v1/'


class Refused(Exception):
    """Erro que não melhora tentando de novo (chave, permissão, imagem recusada)."""


def env():
    f = ROOT / '.env'
    if not f.exists():
        sys.exit('Falta o arquivo roblox/.env. Copie roblox/.env.exemplo e preencha.')
    rows = (line.split('=', 1) for line in f.read_text(encoding='utf-8-sig').splitlines() if '=' in line and not line.startswith('#'))
    v = {k.strip(): x.strip().strip('"') for k, x in rows}
    if not v.get('ROBLOX_API_KEY') or not v.get('ROBLOX_USER_ID', '').isdigit():
        sys.exit('Preencha ROBLOX_API_KEY e ROBLOX_USER_ID (só números) em roblox/.env.')
    return v


def call(key, path, body=None, ctype=None):
    for wait in (2, 5, 15, 30, 60, None):
        req = urllib.request.Request(API + path, data=body, headers={'x-api-key': key, **({'Content-Type': ctype} if ctype else {})})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            text = e.read().decode('utf8', 'replace')[:300]
            if e.code not in (429, 500, 502, 503, 504) or wait is None:
                raise Refused(f'{e.code}: {text}') from None
            time.sleep(float(e.headers.get('Retry-After') or wait))
        except (urllib.error.URLError, TimeoutError) as e:
            # um envio sem resposta pode ter funcionado: no pior caso fica uma cópia sobrando na conta
            if wait is None:
                raise Refused(str(e)) from None
            time.sleep(wait)


def upload(v, file):
    request = {'assetType': 'Image', 'displayName': file.stem[:50], 'description': 'Brainrot Pixel',
               'creationContext': {'creator': {'userId': v['ROBLOX_USER_ID']}}}
    b = uuid.uuid4().hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="request"\r\n\r\n{json.dumps(request)}\r\n'
            f'--{b}\r\nContent-Disposition: form-data; name="fileContent"; filename="{file.name}"\r\n'
            'Content-Type: image/png\r\n\r\n').encode() + file.read_bytes() + f'\r\n--{b}--\r\n'.encode()
    op = call(v['ROBLOX_API_KEY'], 'assets', body, f'multipart/form-data; boundary={b}')
    for i in range(40):
        if op.get('done'):
            break
        time.sleep(min(1 + i * 0.5, 5))
        op = call(v['ROBLOX_API_KEY'], op['path'])
    if op.get('error') or not op.get('response', {}).get('assetId'):
        raise Refused(json.dumps(op.get('error') or op)[:300])
    r = op['response']
    return int(r['assetId']), r.get('moderationResult', {}).get('moderationState', '?')


def save(ids):
    IDS.write_text(json.dumps(ids, indent=0, sort_keys=True) + '\n', encoding='utf8', newline='\n')
    rows = [f'\t{k} = "rbxassetid://{x["id"]}",' for k, x in sorted(ids.items())]
    LUAU.write_text('\n'.join(['-- Gerado por tools/roblox/upload_art.py. Não edite à mão.', 'local ImageIds: { [string]: string } = {',
                               *rows, '}', 'return ImageIds', '']), encoding='utf8', newline='\n')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--teste', action='store_true')
    ap.add_argument('--max', type=int)
    a = ap.parse_args()
    # as versões cinza (variantes) por último: o jogo já funciona sem elas
    files = sorted(IMAGES.glob('*.png'), key=lambda f: (f.stem.startswith('gray_'), f.stem))
    if not files:
        sys.exit('Sem imagens. Rode antes: python tools/roblox/slice_art.py')
    ids = json.loads(IDS.read_text(encoding='utf8')) if IDS.exists() else {}
    ids = {k: x for k, x in ids.items() if (IMAGES / f'{k}.png').exists()}
    sha = {f: hashlib.sha256(f.read_bytes()).hexdigest() for f in files}
    todo = [f for f in files if ids.get(f.stem, {}).get('sha') != sha[f]][:a.max]
    print(f'{len(files)} imagens, {len(todo)} para enviar')
    if a.teste:
        save(ids)
        return
    v = env() if todo else {}
    failed = []
    for n, f in enumerate(todo, 1):
        try:
            asset, state = upload(v, f)
        except Refused as e:
            failed.append(f.name)
            print(f'  ERRO {f.name}: {e}')
            if str(e)[:3] in ('401', '403'):
                sys.exit('A chave foi recusada. Confira a permissao de Assets (leitura e escrita) e o ID do usuario.')
            continue
        ids[f.stem] = {'id': asset, 'sha': sha[f]}
        save(ids)  # a cada imagem, para poder parar no meio
        print(f'  {n}/{len(todo)} {f.name} -> {asset} ({state})')
    save(ids)
    if failed:
        sys.exit(f'{len(failed)} falharam: {", ".join(failed)}. Rode de novo para tentar so essas.')
    print('Pronto.')


if __name__ == '__main__':
    main()

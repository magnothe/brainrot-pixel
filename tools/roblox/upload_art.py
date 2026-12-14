"""Envia as imagens de roblox/build/images e os sons de roblox/build/audio para a sua conta do Roblox (Open Cloud) e anota os IDs.

Só envia o que é novo ou mudou; pode parar e rodar de novo. Chave e usuário ficam em roblox/.env.
Uso:  python tools/roblox/upload_art.py --teste    (só mostra o que faria)
      python tools/roblox/upload_art.py --max 1    (envia uma imagem, para conferir a chave)
      python tools/roblox/upload_art.py            (envia tudo)
      python tools/roblox/upload_art.py --sons     (só os sons; são 7, e o Roblox aceita 10 por mês sem identidade verificada)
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
DATA = ROOT / 'src' / 'shared' / 'Data'


class Kind:
    def __init__(self, folder, ext, mime, asset, ids, luau, label, before):
        self.dir, self.ext, self.mime, self.asset = ROOT / 'build' / folder, ext, mime, asset
        self.ids, self.luau, self.label, self.before = ROOT / 'assets' / ids, luau, label, before


IMAGES = Kind('images', 'png', 'image/png', 'Image', 'image-ids.json', 'ImageIds', 'imagens', 'python tools/roblox/slice_art.py')
SOUNDS = Kind('audio', 'wav', 'audio/wav', 'Audio', 'audio-ids.json', 'AudioIds', 'sons', 'python tools/roblox/audio.py')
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


def upload(v, kind, file):
    request = {'assetType': kind.asset, 'displayName': f'brainrot_{file.stem}'[:50] if kind is SOUNDS else file.stem[:50], 'description': 'Brainrot Pixel',
               'creationContext': {'creator': {'userId': v['ROBLOX_USER_ID']}}}
    b = uuid.uuid4().hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="request"\r\n\r\n{json.dumps(request)}\r\n'
            f'--{b}\r\nContent-Disposition: form-data; name="fileContent"; filename="{file.name}"\r\n'
            f'Content-Type: {kind.mime}\r\n\r\n').encode() + file.read_bytes() + f'\r\n--{b}--\r\n'.encode()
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


def save(kind, ids):
    kind.ids.write_text(json.dumps(ids, indent=0, sort_keys=True) + '\n', encoding='utf8', newline='\n')
    rows = [f'\t{k} = "rbxassetid://{x["id"]}",' for k, x in sorted(ids.items())]
    (DATA / f'{kind.luau}.luau').write_text('\n'.join(['-- Gerado por tools/roblox/upload_art.py. Não edite à mão.', f'local {kind.luau}: {{ [string]: string }} = {{',
                               *rows, '}', f'return {kind.luau}', '']), encoding='utf8', newline='\n')


def send(kind, a):
    # as versões cinza (variantes) por último: o jogo já funciona sem elas
    files = sorted(kind.dir.glob(f'*.{kind.ext}'), key=lambda f: (f.stem.startswith('gray_'), f.stem))
    if not files:
        print(f'Sem {kind.label}. Rode antes: {kind.before}')
        return []
    ids = json.loads(kind.ids.read_text(encoding='utf8')) if kind.ids.exists() else {}
    names = {f.stem for f in files}
    ids = {k: x for k, x in ids.items() if k in names}
    sha = {f: hashlib.sha256(f.read_bytes()).hexdigest() for f in files}
    todo = [f for f in files if ids.get(f.stem, {}).get('sha') != sha[f]][:a.max]
    print(f'{len(files)} {kind.label}, {len(todo)} para enviar')
    save(kind, ids)
    if a.teste or not todo:
        return []
    v = env()
    failed = []
    for n, f in enumerate(todo, 1):
        try:
            asset, state = upload(v, kind, f)
        except Refused as e:
            failed.append(f.name)
            print(f'  ERRO {f.name}: {e}')
            if str(e)[:3] in ('401', '403'):
                sys.exit('A chave foi recusada. Confira a permissao de Assets (leitura e escrita) e o ID do usuario.')
            continue
        ids[f.stem] = {'id': asset, 'sha': sha[f]}
        save(kind, ids)  # a cada arquivo, para poder parar no meio
        print(f'  {n}/{len(todo)} {f.name} -> {asset} ({state})')
    return failed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--teste', action='store_true')
    ap.add_argument('--max', type=int)
    ap.add_argument('--sons', action='store_true')
    a = ap.parse_args()
    # --max 1 serve para conferir a chave: envia só uma imagem
    kinds = [SOUNDS] if a.sons else [IMAGES] if a.max else [SOUNDS, IMAGES]
    failed = [f for k in kinds for f in send(k, a)]
    if failed:
        sys.exit(f'{len(failed)} falharam: {", ".join(failed)}. Rode de novo para tentar so essas.')
    print('Pronto.')


if __name__ == '__main__':
    main()

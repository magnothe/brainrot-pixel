"""Música dos vídeos: a mesma do jogo, acelerando até a nota final cair quando o logo aparece.
Uso: python tools/video/musica_video.py   (depois: montar_video.py)
"""
import sys, wave, pathlib, tempfile
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'roblox'))
import audio as A

def times(n_units, final_at, dt0, last_units=4):
    """colcheias que encurtam aos poucos; a colcheia n_units-last_units começa em final_at."""
    k = n_units - last_units
    lo, hi = 0.9, 1.0
    for _ in range(80):  # acha o quanto encurta por colcheia
        r = (lo + hi) / 2
        s = dt0 * (1 - r ** k) / (1 - r)
        lo, hi = (r, hi) if s < final_at else (lo, r)
    dts = [dt0 * r ** u for u in range(k)] + [dt0 * r ** k] * last_units
    t = np.concatenate([[0], np.cumsum(dts)])
    return list(t), dts[0], dts[k - 1]

def make(name, parts, total, final_at, dt0):
    n = len(parts) * 32
    ts, a, b = times(n, final_at, dt0)
    data = np.concatenate([A.rei(ts, parts=parts, loop=False), np.zeros(A.SR * 2)])
    m = A.Track(len(data) / A.SR); m.data[:] = data
    fin = ts[n - 4]
    m.noise(1.15, type='lowpass', freq=6000, sweep=1500, gain=0.12, delay=fin)  # prato na nota final
    m.tone(61.7, 2.6, type='triangle', gain=0.25, delay=fin)                  # Si bem grave
    for n in (59, 62, 66, 71):                                                # acorde de Si menor soando no logo
        m.tone(A.midi_hz(n), 2.6, type='square', gain=0.045, delay=fin, attack=0.01)
    out = m.data[:int(total * A.SR)]
    out = out / np.abs(out).max() * 0.89
    work = pathlib.Path(tempfile.gettempdir()) / 'brainrot_video'
    work.mkdir(exist_ok=True)
    p = work / f'{name}.wav'
    with wave.open(str(p), 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(A.SR)
        f.writeframes((out * 32767).astype('<i2').tobytes())
    print(name, f'colcheia de {a:.3f}s até {b:.3f}s, nota final em {fin:.2f}s, arquivo {len(out)/A.SR:.2f}s')

T, S, F = A.TEMA, A.SEGUNDA, A.FIM
make('video_roblox', [(T, 0, 47), (T, 12, 47), (S, 0, 54), (S, 12, 54), (T, 0, 47), (F, 12, 47)], 26.2, 23.7, 0.17)
make('video_tiktok', [(T, 0, 47), (T, 12, 47), (S, 0, 54), (F, 12, 47)], 19.4, 16.6, 0.17)

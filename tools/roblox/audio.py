"""Grava em arquivo os sons que a web cria na hora (src/audio/audio.js), com as mesmas notas, timbres e volumes.

Saída em roblox/build/audio: sfx.wav (todos os efeitos em sequência; cada um toca só o seu pedaço) e music_rei.wav, a
música de todos os cenários (uma só: o Roblox aceita só 10 áudios por mês de conta sem identidade verificada).
Uso:  python tools/roblox/audio.py
"""
import math
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'roblox'
OUT = ROOT / 'build' / 'audio'
LUAU = ROOT / 'src' / 'shared' / 'Data' / 'Sounds.luau'
SR = 44100
GAP = 0.35  # silêncio entre os efeitos, para um nunca vazar no outro
PEAK = 0.89

rng = np.random.default_rng(7)  # sempre o mesmo ruído: o arquivo não muda à toa
NOISE = rng.uniform(-1, 1, int(SR * 1.2))


def osc(kind, phase, top):
    """Onda sem serrilhado: só os harmônicos que cabem na taxa do arquivo. top = maior frequência do trecho."""
    if kind == 'sine':
        return np.sin(phase)
    out = np.zeros_like(phase)
    for n in range(1, int(min(200, SR / 2 / top)) + 1):
        if kind == 'sawtooth':
            out += (2 / math.pi) * (-1) ** (n + 1) * np.sin(n * phase) / n
        elif n % 2:
            if kind == 'square':
                out += (4 / math.pi) * np.sin(n * phase) / n
            else:  # triangle
                out += (8 / math.pi**2) * (-1) ** ((n - 1) // 2) * np.sin(n * phase) / n**2
    return out


class Track:
    def __init__(self, seconds, loop=False):
        self.data = np.zeros(int(round(seconds * SR)))
        self.loop = loop
        self.end = 0.0

    def add(self, at, samples):
        i = int(round(at * SR))
        self.end = max(self.end, at + len(samples) / SR)
        if self.loop:  # o fim da última nota continua no começo: a volta não faz estalo
            np.add.at(self.data, (i + np.arange(len(samples))) % len(self.data), samples)
        else:
            self.data[i:i + len(samples)] += samples

    def tone(self, freq, dur, type='square', gain=0.15, slide=None, delay=0.0, attack=0.005):
        t = np.arange(int(dur * SR)) / SR
        if slide:
            k = math.log(max(20, slide) / freq) / dur
            phase = 2 * math.pi * freq * (np.exp(k * t) - 1) / k
        else:
            phase = 2 * math.pi * freq * t
        with np.errstate(over='ignore'):
            env = np.where(t < attack, 0.0001 * (gain / 0.0001) ** (t / attack),
                           gain * (0.0001 / gain) ** ((t - attack) / (dur - attack)))
        self.add(delay, osc(type, phase, max(freq, slide or 0)) * env)

    def noise(self, dur, freq=1200, q=1.0, type='bandpass', gain=0.2, delay=0.0, sweep=None):
        n = int(dur * SR)
        src = NOISE[:n]
        out = np.zeros(n)
        x1 = x2 = y1 = y2 = 0.0
        for i in range(n):
            f = freq * (sweep / freq) ** (i / n) if sweep else freq
            w = 2 * math.pi * f / SR
            c = math.cos(w)
            if type == 'lowpass':  # na WebAudio o Q do lowpass é em decibéis
                a = math.sin(w) / (2 * 10 ** (q / 20))
                b0, b1, b2 = (1 - c) / 2, 1 - c, (1 - c) / 2
            else:
                a = math.sin(w) / (2 * q)
                b0, b1, b2 = a, 0.0, -a
            x = src[i]
            y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a)
            x2, x1, y2, y1 = x1, x, y1, y
            out[i] = y
        t = np.arange(n) / SR
        self.add(delay, out * gain * (0.0001 / gain) ** (t / dur))

    def arp(self, notes, step, dur=None, delay=0.0, **o):
        for i, f in enumerate(notes):
            self.tone(f, dur or step * 1.6, delay=delay + i * step, **o)


C4, E4, G4, B4, C5, D5, E5, G5, A5, C6, E6, G6 = 262, 330, 392, 494, 523, 587, 659, 784, 880, 1047, 1319, 1568


def sounds():
    s = {}

    def new(name):
        s[name] = Track(3)
        return s[name]

    new('click').tone(720, 0.04, gain=0.06)
    new('blip').tone(680, 0.025, gain=0.025)
    a = new('hit'); a.noise(0.07, freq=1400, gain=0.12); a.tone(190, 0.07, slide=90, gain=0.08)
    a = new('crit'); a.noise(0.12, freq=900, gain=0.2); a.tone(520, 0.12, slide=200, gain=0.12)
    a.tone(1568, 0.08, type='triangle', gain=0.07, delay=0.02)
    new('heal').arp([E5, A5, C6], 0.05, type='sine', gain=0.09, dur=0.14)
    new('shield').arp([C5, G5], 0.06, type='triangle', gain=0.09, dur=0.22)
    new('stun').tone(620, 0.3, type='triangle', slide=240, gain=0.07)
    new('taunt').tone(150, 0.25, type='sawtooth', slide=230, gain=0.07)
    new('death').tone(320, 0.35, type='sawtooth', slide=55, gain=0.08)
    new('ult').arp([G4, C5, E5, G5, C6], 0.045, gain=0.08, dur=0.12)
    a = new('blast'); a.noise(0.5, type='lowpass', freq=1800, sweep=120, gain=0.3)
    a.tone(130, 0.45, type='sawtooth', slide=40, gain=0.12)
    new('wave').arp([C5, G5], 0.09, gain=0.07, dur=0.14)
    a = new('boss')
    a.tone(110, 0.9, type='sawtooth', gain=0.1, attack=0.05)
    a.tone(116.5, 0.9, type='sawtooth', gain=0.08, attack=0.05)
    a.tone(55, 0.9, type='square', gain=0.07, attack=0.05)
    a = new('bossDown'); a.noise(0.7, type='lowpass', freq=2400, sweep=80, gain=0.3)
    a.arp([C5, E5, G5, C6], 0.08, gain=0.08, dur=0.2, delay=0.25)
    new('win').arp([C5, E5, G5, C6, G5, C6], 0.09, gain=0.08, dur=0.16)
    new('lose').arp([G4, E4, C4], 0.16, type='triangle', gain=0.1, dur=0.3)
    new('coin').arp([B4 * 2, E6], 0.05, gain=0.05, dur=0.08)
    new('levelUp').arp([C5, D5, E5, G5, C6], 0.06, type='triangle', gain=0.1, dur=0.14)
    a = new('buy'); a.arp([E6, G6], 0.05, gain=0.05, dur=0.08); a.noise(0.06, freq=5000, gain=0.05, delay=0.1)
    new('claim').arp([G5, C6, E6], 0.06, type='triangle', gain=0.08, dur=0.12)
    new('star').arp([E6, G6], 0.04, type='triangle', gain=0.08, dur=0.18)
    a = new('summonDrop'); a.noise(0.15, type='lowpass', freq=500, gain=0.3); a.tone(90, 0.18, type='sine', slide=50, gain=0.25)
    a = new('summonShake')
    for i in range(6):
        a.noise(0.04, freq=2500, gain=0.06, delay=i * 0.11)
    new('dialogOpen').tone(880, 0.06, type='triangle', gain=0.05)
    opens = {'Comum': [C5, E5], 'Raro': [C5, E5, G5], 'Epico': [C5, E5, G5, C6], 'Lendario': [C5, E5, G5, C6, E6],
             'Mitico': [C5, E5, G5, C6, E6, G6, E6, G6]}
    for rarity, notes in opens.items():
        a = new(f'open{rarity}')
        a.noise(0.25, freq=3000, q=0.5, gain=0.12)
        a.arp(notes, 0.07, type='triangle', gain=0.09, dur=0.2, delay=0.05)
    return s


# ---------------------------------------------------------------- música
# "Na Gruta do Rei da Montanha" (Grieg, 1875: domínio público), tocada em 8-bit pelo próprio jogo.
# Notas conferidas com a partitura em Si menor (flutetunes.com). Nota MIDI e duração em colcheias.
# notas MIDI com "m" na frente, para não confundir com as frequências dos efeitos (C4, E4... lá em cima)
mB3, mC4, mCs4, mD4, mE4, mF4, mFs4, mGs4, mA4, mAs4, mB4, mCs5, mD5 = 59, 60, 61, 62, 64, 65, 66, 68, 69, 70, 71, 73, 74
TEMA = [(mB3, 1), (mCs4, 1), (mD4, 1), (mE4, 1), (mFs4, 1), (mD4, 1), (mFs4, 2), (mF4, 1), (mCs4, 1), (mF4, 2), (mE4, 1), (mC4, 1), (mE4, 2),
        (mB3, 1), (mCs4, 1), (mD4, 1), (mE4, 1), (mFs4, 1), (mD4, 1), (mFs4, 1), (mB4, 1), (mA4, 1), (mFs4, 1), (mD4, 1), (mFs4, 1), (mA4, 4)]
SEGUNDA = [(mFs4, 1), (mGs4, 1), (mAs4, 1), (mB4, 1), (mCs5, 1), (mAs4, 1), (mCs5, 2), (mD5, 1), (mAs4, 1), (mD5, 2), (mCs5, 1), (mAs4, 1), (mCs5, 2),
           (mFs4, 1), (mGs4, 1), (mAs4, 1), (mB4, 1), (mCs5, 1), (mAs4, 1), (mCs5, 2), (mD5, 1), (mAs4, 1), (mD5, 2), (mCs5, 4)]
FIM = TEMA[:21] + [(mFs4, 1), (mD4, 1), (mFs4, 1), (mB4, 1), (mB3, 4)]
# (frase, transposição, nota grave). Cada frase tem 32 colcheias.
JOGO = [(TEMA, 0, 47), (TEMA, 12, 47), (SEGUNDA, 0, 54), (SEGUNDA, 12, 54), (TEMA, 0, 47), (FIM, 12, 47)]
COLCHEIA = 0.2  # segundos, no jogo


def midi_hz(n):
    return 440 * 2 ** ((n - 69) / 12)


def rei(times, parts=JOGO, loop=True):
    """times[i] = segundo em que começa a colcheia i (uma a mais que o total, para saber o fim).
    Tempo fixo para o jogo; o vídeo passa tempos que vão acelerando, como na peça original."""
    n_units = len(times) - 1
    m = Track(times[-1] + (0 if loop else 1.5), loop=loop)
    for p, (notes, shift, root) in enumerate(parts):
        u = p * 32
        for note, d in notes:
            t0 = times[u]
            dur = (times[u + 1] - t0) * 0.6 if d == 1 else (times[u + d] - t0) * 0.85
            m.tone(midi_hz(note + shift), dur, type='square', gain=0.08, delay=t0, attack=0.004)
            m.tone(midi_hz(note + shift + 12), dur * 0.8, type='triangle', gain=0.03, delay=t0, attack=0.004)
            u += d
        for k in range(32):
            u = p * 32 + k
            t0, q = times[u], times[u + 1] - times[u]
            if k % 2 == 0:  # baixo marcando o tempo: tônica e quinta
                m.tone(midi_hz(root + (7 if k % 4 else 0)), q * 1.1, type='triangle', gain=0.13, delay=t0, attack=0.004)
            if k % 8 in (0, 4):
                m.tone(110, 0.12, type='sine', slide=45, gain=0.2, delay=t0)  # bumbo
            elif k % 8 in (2, 6):
                m.noise(0.08, freq=2200, q=0.7, gain=0.07, delay=t0)  # caixa
            else:
                m.noise(0.03, freq=7000, q=0.8, gain=0.025, delay=t0)  # chimbal
    assert u + 1 == n_units, (u, n_units)
    return m.data


def music():
    return rei([i * COLCHEIA for i in range(len(JOGO) * 32 + 1)])


def write(name, data, scale):
    with wave.open(str(OUT / f'{name}.wav'), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((np.clip(data * scale, -1, 1) * 32767).astype('<i2').tobytes())


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rows, parts, at = [], [], 0.0
    for name, tr in sounds().items():
        n = int((tr.end + GAP) * SR)
        rows.append(f'\t\t{name} = {{ {at:.4f}, {tr.end:.3f} }},')
        parts.append(tr.data[:n])
        at += n / SR
    sfx = np.concatenate(parts)
    songs = {'music_rei': music()}
    # cada grupo sai no volume máximo do arquivo; "gain" devolve o volume original na hora de tocar
    ks = PEAK / np.abs(sfx).max()
    km = PEAK / max(np.abs(x).max() for x in songs.values())
    write('sfx', sfx, ks)
    for name, x in songs.items():
        write(name, x, km)
    LUAU.write_text('\n'.join([
        '-- Gerado por tools/roblox/audio.py. Não edite à mão.',
        '-- sfx: nome = { início no arquivo, duração } em segundos. gain: volume de tocar com o controle no máximo.',
        'return {', f'\tsfxGain = {0.9 / ks:.4f},', f'\tmusicGain = {0.9 * 0.55 / km:.4f},', '\tsfx = {', *rows,
        '\t} :: { [string]: { number } },', '}', '']), encoding='utf8', newline='\n')
    print(f'{len(rows)} efeitos ({at:.1f} s) e {len(songs)} musicas em {OUT}')


if __name__ == '__main__':
    main()

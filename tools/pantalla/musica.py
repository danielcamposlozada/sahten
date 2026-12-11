#!/usr/bin/env python3
"""Música original para las stories de Sahten (sin samples ni fragmentos de canciones).

Darbuka en ritmo maqsum, riq, bajo, bordón y un oud (Karplus-Strong) en maqam hiyaz sobre Re.
Todo se sintetiza aquí, así que no hay derechos de terceros. Cada pista dura lo mismo que su
video y termina con una cadencia en Re.

    python3 tools/pantalla/musica.py 22.1 salida.wav [semilla]
"""
import sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
BPM = int(__import__("os").environ.get("BPM", 100))  # la versión rápida usa 112
E8 = 60 / BPM / 2  # duración de una corchea (s)


def env_exp(n, tau):
    return np.exp(-np.arange(n) / (tau * SR))


def bp(x, lo, hi):
    return sosfilt(butter(2, [lo, hi], btype='band', fs=SR, output='sos'), x)


def hp(x, f):
    return sosfilt(butter(2, f, btype='high', fs=SR, output='sos'), x)


def lp(x, f):
    return sosfilt(butter(2, f, btype='low', fs=SR, output='sos'), x)


rng = np.random.default_rng(7)


# ── Percusión ──
def doum(v=1.0):
    n = int(.55 * SR); t = np.arange(n) / SR
    f = 62 + 58 * np.exp(-t / .045)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, .22)
    skin = np.sin(2 * np.pi * 185 * t) * env_exp(n, .06) * .35
    click = lp(rng.standard_normal(n), 2500) * env_exp(n, .006) * .4
    return v * (body + skin + click)


def tek(v=1.0, bright=1.0):
    n = int(.18 * SR); t = np.arange(n) / SR
    noise = bp(rng.standard_normal(n), 1500, 5200) * env_exp(n, .016)
    ring = np.sin(2 * np.pi * 3150 * t) * env_exp(n, .03) * .25 + np.sin(2 * np.pi * 1420 * t) * env_exp(n, .02) * .3
    return v * (noise * .9 * bright + ring)


def riq(v=1.0):
    n = int(.22 * SR)
    jing = lp(hp(rng.standard_normal(n), 6000), 11000) * env_exp(n, .045)
    jing *= 1 + .5 * np.sin(2 * np.pi * 47 * np.arange(n) / SR)  # leve batido de sonajas
    return v * jing


# ── Instrumentos con altura ──
def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def oud(midi, dur, v=1.0):
    """Cuerda pulsada (Karplus-Strong) con cuerpo y púa."""
    f = hz(midi); n = int((dur + .9) * SR); p = int(SR / f)
    buf = lp(rng.uniform(-1, 1, p), 3200 + 1200 * v)
    out = np.zeros(n); damp = .996 if midi < 55 else .994
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = damp * .5 * (buf[i % p] + buf[(i + 1) % p])
    out = bp(out, 90, 5200) + .25 * bp(out, 180, 420)  # cuerpo de madera
    rel = np.ones(n); cut = int(dur * SR)
    if cut < n:
        rel[cut:] = np.exp(-np.arange(n - cut) / (.12 * SR))
    return v * out * rel


def bass(midi, dur, v=1.0):
    n = int((dur + .3) * SR); t = np.arange(n) / SR; f = hz(midi)
    x = np.sin(2 * np.pi * f * t) + .3 * np.sin(4 * np.pi * f * t)
    e = np.minimum(1, t / .01) * np.exp(-t / .5)
    return v * x * e


def drone(n):
    t = np.arange(n) / SR
    lfo = .75 + .25 * np.sin(2 * np.pi * .13 * t)
    x = sum(a * np.sin(2 * np.pi * hz(m) * t + ph) for m, a, ph in [(38, .5, 0), (45, .32, 1), (50, .22, 2), (57, .08, .5)])
    return lp(x, 900) * lfo


# Maqam hiyaz sobre Re: Re Mib Fa# Sol La Sib Do Re (MIDI desde Re3)
SCALE = [50, 51, 54, 55, 57, 58, 60, 62, 63, 66, 67, 69]
# Motivos de 2 compases (16 corcheas): (grado, corcheas)
MOTIFS = {
    'A': [(4, 1), (5, 1), (4, 1), (3, 1), (2, 2), (1, 1), (2, 1), (3, 2), (2, 1), (1, 1), (0, 4)],
    'B': [(7, 1), (6, 1), (5, 1), (4, 1), (5, 2), (4, 1), (3, 1), (2, 1), (3, 1), (2, 1), (1, 1), (2, 4)],
    'C': [(7, 2), (8, 1), (7, 1), (9, 2), (8, 1), (7, 1), (6, 1), (7, 1), (6, 1), (5, 1), (4, 4)],
    'D': [(4, 1), (3, 1), (2, 1), (1, 1), (2, 2), (1, 1), (0, 1), (1, 1), (2, 1), (1, 1), (0, 1), (0, 4)],
}
ROOT = {'A': 38, 'B': 45, 'C': 43, 'D': 38}  # bajo por frase (Re, La, Sol, Re)
# Maqsum: D T . T D . T .
MAQSUM = ['D', 'T', None, 'T', 'D', None, 'T', None]


def place(track, x, t, pan=0.0):
    i = int(t * SR)
    if i >= track.shape[1]:
        return
    x = x[: track.shape[1] - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    track[0, i:i + len(x)] += x * l * 1.41
    track[1, i:i + len(x)] += x * r * 1.41


def compose(dur, seed=0):
    global rng
    rng = np.random.default_rng(seed + 7)
    n = int(dur * SR)
    perc, mel, low = (np.zeros((2, n)) for _ in range(3))
    end_hit = dur - 1.55          # golpe final (doum + acorde) antes de la cola
    N = int(end_hit / E8)         # corcheas útiles
    bar = 8 * E8
    intro = 2 * bar               # dos compases de percusión antes de la melodía
    # Percusión
    for k in range(N):
        t = k * E8; pos = k % 8; barno = k // 8
        stroke = MAQSUM[pos]
        fill = (barno % 4 == 3) and pos >= 5  # redoble cada 4 compases
        if stroke == 'D':
            place(perc, doum(.95 if pos == 0 else .75), t, -.05)
        elif stroke == 'T':
            place(perc, tek(.55 + .1 * rng.random()), t, .15)
        elif t > bar:
            place(perc, tek(.18, .6), t, .2)  # ka fantasma
        if fill:
            place(perc, tek(.35, .8), t + E8 / 2, .2)
        if t >= bar / 2:
            place(perc, riq(.32 if pos % 2 == 0 else .18), t, -.35)
        if t >= bar and pos % 2 == 1:
            place(perc, riq(.12), t + E8 / 2, -.35)
    # Melodía: frases de atrás hacia adelante, la última es la cadencia (D) y termina en el golpe final.
    order = ['D']; cyc = ['C', 'B', 'A', 'D', 'C', 'A', 'B', 'A']
    while len(order) * 16 < N:
        order.insert(0, cyc[(len(order) - 1 + seed) % len(cyc)])
    start = N - len(order) * 16
    k = start
    for name in order:
        root_t = k * E8
        if root_t >= intro - 1e-6:
            for b in range(2):
                place(low, bass(ROOT[name], bar * .9, .55), root_t + b * bar, 0)
                place(low, bass(ROOT[name] + 7, E8 * .9, .3), root_t + b * bar + 4 * E8, 0)
        for deg, le in MOTIFS[name]:
            t = k * E8; k += le
            if t < intro - 1e-6:
                continue
            m = SCALE[deg]
            if le >= 2:  # trémolo (risha) en las notas largas
                for j in range(le * 2):
                    place(mel, oud(m, E8 / 2, .5 if j else .8), t + j * E8 / 2, -.2)
            else:
                place(mel, oud(m, E8 * .95, .75), t, -.2)
    # Golpe final: doum + Re grave + quinta, trémolo corto
    place(perc, doum(1.1), end_hit, 0)
    place(perc, riq(.4), end_hit, -.3)
    place(low, bass(38, 1.4, .8), end_hit, 0)
    for j in range(6):
        place(mel, oud(50 if j % 2 == 0 else 57, E8 / 2, .7 - j * .08), end_hit + j * E8 / 2, -.2)
    place(mel, oud(62, 1.3, .55), end_hit + 3 * E8, .1)
    # Bordón suave durante todo el tema
    dr = drone(n) * .05
    fade_in = np.minimum(1, np.arange(n) / (1.5 * SR))
    low += np.vstack([dr, dr]) * fade_in
    # Reverberación corta (sala)
    m = int(1.1 * SR)
    ir = rng.standard_normal(m) * np.exp(-np.arange(m) / (.28 * SR)); ir = lp(ir, 5000); ir /= np.abs(ir).sum() / 6
    wet = np.vstack([fftconvolve(mel[c] + .4 * perc[c], ir)[:n] for c in range(2)])
    mix = .5 * perc + 1.45 * mel + .85 * low + .9 * wet
    # Fundido final y arranque limpio
    tail = int(.9 * SR)
    mix[:, -tail:] *= np.linspace(1, 0, tail) ** 2
    mix[:, :int(.02 * SR)] *= np.linspace(0, 1, int(.02 * SR))
    return mix / (np.abs(mix).max() + 1e-9) * .89


if __name__ == '__main__':
    from scipy.io import wavfile
    dur, out = float(sys.argv[1]), sys.argv[2]
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    wavfile.write(out, SR, (compose(dur, seed).T * 32767).astype(np.int16))

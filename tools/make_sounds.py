#!/usr/bin/env python3
"""Dev tool (not needed to use the pack): generates the 5 short, soft alert sounds (sine/bell tones with gentle decay).
usage: python3 tools/make_sounds.py   -> writes sounds/*.wav (and botrix-assets/*.mp3 if ffmpeg exists)"""
import math, struct, wave, os, subprocess, shutil
SR = 44100
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); out = os.path.join(root, 'sounds'); os.makedirs(out, exist_ok=True)
N = {'C5': 523.25, 'E5': 659.25, 'G5': 783.99, 'A5': 880.0, 'B5': 987.77, 'C6': 1046.5, 'E6': 1318.5, 'G6': 1568.0, 'D5': 587.33, 'A4': 440.0}

def bell(freq, dur, amp=0.5):
    n = int(SR * dur); a = []
    for i in range(n):
        t = i / SR
        env = min(1, t / 0.006) * math.exp(-t * 5.2)
        s = math.sin(2 * math.pi * freq * t) + 0.28 * math.sin(2 * math.pi * freq * 2.0 * t) * math.exp(-t * 3) + 0.1 * math.sin(2 * math.pi * freq * 3.01 * t) * math.exp(-t * 6)
        a.append(s * env * amp)
    return a

def mix(notes, total):
    buf = [0.0] * int(SR * total)
    for start, freq, dur, amp in notes:
        s0 = int(SR * start)
        for i, v in enumerate(bell(freq, dur, amp)):
            if s0 + i < len(buf): buf[s0 + i] += v
    # soft low-pass (1-pole) + fade-out to avoid clicks
    y = 0.0; k = 0.55
    for i in range(len(buf)):
        y += k * (buf[i] - y); buf[i] = y
    fade = int(SR * 0.08)
    for i in range(fade): buf[len(buf) - 1 - i] *= i / fade
    peak = max(1e-6, max(abs(v) for v in buf)); return [v / peak * 0.8 for v in buf]

def save(name, samples):
    p = os.path.join(out, name + '.wav')
    with wave.open(p, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, v)) * 32767)) for v in samples))
    if shutil.which('ffmpeg'):
        bd = os.path.join(root, 'botrix-assets'); os.makedirs(bd, exist_ok=True)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-codec:a', 'libmp3lame', '-b:a', '128k', os.path.join(bd, name + '.mp3')])

save('follow', mix([(0, N['E5'], .7, .8), (0.11, N['A5'], 1.0, .8)], 1.2))
save('sub', mix([(0, N['C5'], .8, .7), (0.1, N['E5'], .8, .7), (0.2, N['G5'], 1.2, .8)], 1.5))
save('gift', mix([(0, N['G5'], .6, .6), (0.09, N['B5'], .6, .6), (0.18, N['D5'] * 2, .7, .7), (0.30, N['G6'], 1.2, .7)], 1.6))
save('kicks', mix([(0, N['A5'], .5, .7), (0.08, N['E6'], 1.0, .7)], 1.1))
save('host', mix([(0, N['A4'], .9, .8), (0.0, N['E5'], .9, .5), (0.22, N['A5'], 1.3, .8), (0.22, N['C6'], 1.3, .4)], 1.7))

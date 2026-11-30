#!/usr/bin/env python3
"""Dev tool: builds previews/gaming-scene-mock.png (overlays over a dark game-like fake background), alerts-all-types.png, camera-frame-goal-states.png.
Needs Pillow + numpy. Run after tools/render-previews.mjs."""
import os, random, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); pv = os.path.join(root, 'previews'); tr = os.path.join(pv, 'transparent')
W, H = 1920, 1080
random.seed(7); np.random.seed(7)

def game_bg():
    y = np.linspace(0, 1, H)[:, None, None]
    top = np.array([22, 30, 46]); mid = np.array([58, 52, 62]); bot = np.array([14, 18, 20])
    sky = np.where(y < .55, top + (mid - top) * (y / .55), mid + (bot - mid) * ((y - .55) / .45))
    img = np.repeat(sky, W, axis=1).astype(float)
    im = Image.fromarray(img.clip(0, 255).astype('uint8'))
    d = ImageDraw.Draw(im, 'RGBA')
    for k, (base, col, amp) in enumerate([(640, (34, 38, 52, 255), 90), (720, (24, 28, 38, 255), 70), (800, (16, 20, 26, 255), 50)]):
        pts = [(0, H)]; ph = random.random() * 6
        for x in range(0, W + 20, 20): pts.append((x, base + math.sin(x / (180 - k * 30) + ph) * amp + math.sin(x / 47 + ph * 2) * 18))
        pts.append((W, H)); d.polygon(pts, fill=col)
    # glowing sun / moon
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(glow); gd.ellipse((1180, 170, 1380, 370), fill=(255, 190, 120, 160)); glow = glow.filter(ImageFilter.GaussianBlur(60)); im.paste(glow, (0, 0), glow)
    # fake game HUD (so the overlays are judged against a busy screen): unit frame top-left, minimap top-right, action bar bottom-centre
    d = ImageDraw.Draw(im, 'RGBA')
    d.rounded_rectangle((260, 40, 560, 110), 10, fill=(10, 12, 16, 190), outline=(120, 110, 90, 200)); d.rectangle((276, 62, 540, 74), fill=(60, 160, 60, 230)); d.rectangle((276, 84, 480, 94), fill=(50, 90, 200, 230))
    d.ellipse((1640, 40, 1860, 260), fill=(10, 14, 18, 200), outline=(130, 115, 85, 230), width=4)
    for i in range(12): d.rounded_rectangle((590 + i * 62, 990, 646 + i * 62, 1046), 6, fill=(12, 14, 18, 215), outline=(120, 105, 80, 220))
    # grain
    n = (np.random.randn(H, W, 1) * 4).repeat(3, axis=2); a = np.asarray(im).astype(float) + n
    return Image.fromarray(a.clip(0, 255).astype('uint8')).convert('RGBA')

def fake_cam():
    c = Image.new('RGBA', (384, 216), (30, 34, 42, 255)); d = ImageDraw.Draw(c)
    for yy in range(216): d.line((0, yy, 384, yy), fill=(46 - yy // 8, 52 - yy // 8, 66 - yy // 6, 255))
    d.ellipse((147, 52, 237, 142), fill=(120, 104, 96, 255)); d.rounded_rectangle((97, 140, 287, 260), 60, fill=(70, 78, 98, 255))
    return c

bg = game_bg()
bg.alpha_composite(fake_cam(), (32, 832))
for f in ['cap-camera-frame.png', 'cap-chat.png', 'cap-alerts-follow.png']:
    bg.alpha_composite(Image.open(os.path.join(tr, f)).convert('RGBA'))
bg.convert('RGB').save(os.path.join(pv, 'gaming-scene-mock.png'))

# all alert types, one sheet (crop the card area of each capture)
names = ['follow', 'sub', 'resub', 'gift', 'kicks', 'raid']
sheet = Image.new('RGBA', (1320, 3 * 150 + 40), (20, 22, 26, 255))
for i, n in enumerate(names):
    im = Image.open(os.path.join(tr, f'cap-alerts-{n}.png')).convert('RGBA').crop((660, 20, 1260, 180)); sheet.alpha_composite(im, (30 + (i % 2) * 640, 20 + (i // 2) * 150))
sheet.convert('RGB').save(os.path.join(pv, 'alerts-all-types.png'))

# goal states
st = Image.new('RGBA', (3 * 460 + 40, 340), (24, 26, 30, 255))
for i, n in enumerate(['cap-camera-frame', 'cap-camera-frame-live', 'cap-camera-frame-reached']):
    im = Image.open(os.path.join(tr, n + '.png')).convert('RGBA').crop((10, 760, 470, 1080)); base = Image.new('RGBA', im.size, (24, 26, 30, 255)); base.alpha_composite(fake_cam(), (22, 124 + 24)) if False else None; st.alpha_composite(im, (20 + i * 460, 10))
st.convert('RGB').save(os.path.join(pv, 'camera-frame-goal-states.png'))
jc = Image.open(os.path.join(pv, 'just-chatting-frame.png')).convert('RGBA'); jc.alpha_composite(Image.open(os.path.join(tr, 'cap-chat-jc.png')).convert('RGBA')); jc.convert('RGB').save(os.path.join(pv, 'just-chatting-with-chat.png'))
npimg = game_bg(); npimg.alpha_composite(fake_cam(), (32, 832))
for f in ['cap-camera-frame.png', 'cap-now-playing.png']: npimg.alpha_composite(Image.open(os.path.join(tr, f)).convert('RGBA'))
npimg.convert('RGB').save(os.path.join(pv, 'now-playing.png'))
sz = Image.new('RGBA', (800, 440), (26, 28, 34, 255))
for i, n in enumerate(['cap-now-playing-mini', 'cap-now-playing', 'cap-now-playing-full']):
    im = Image.open(os.path.join(tr, n + '.png')).convert('RGBA').crop((1350, 0, 1920, 140)); sz.alpha_composite(im, (115, 15 + i * 140))
sz.convert('RGB').save(os.path.join(pv, 'now-playing-sizes.png'))
print('ok')

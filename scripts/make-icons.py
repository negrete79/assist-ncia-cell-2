#!/usr/bin/env python3
"""Gera os ícones PWA da NEGRET'S (diamante dourado + N serifado)."""
from PIL import Image, ImageDraw, ImageFont
import os

GOLD = (212, 175, 55, 255)
BLACK = (8, 8, 8, 255)

FONT = None
for p in [
    '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
]:
    if os.path.exists(p):
        FONT = p
        break
assert FONT, 'fonte serifada não encontrada'


def make(size: int) -> Image.Image:
    img = Image.new('RGBA', (size, size), BLACK)
    d = ImageDraw.Draw(img)
    s = size / 512.0

    # diamante externo
    w_out = 3.0 * s
    cx, cy = size / 2, size / 2
    half_out = 224 * s
    outer = [(cx, cy - half_out), (cx + half_out, cy), (cx, cy + half_out), (cx - half_out, cy)]
    d.polygon(outer, fill=BLACK, outline=GOLD, width=max(1, round(w_out)))

    # diamante interno
    half_in = 140 * s
    inner = [(cx, cy - half_in), (cx + half_in, cy), (cx, cy + half_in), (cx - half_in, cy)]
    d.line(inner + [inner[0]], fill=GOLD, width=max(1, round(1.4 * s)), joint='curve')

    # letra N
    fs = round(200 * s)
    font = ImageFont.truetype(FONT, fs)
    bbox = d.textbbox((0, 0), 'N', font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text((cx - tw / 2 - bbox[0], cy - th / 2 - bbox[1]), 'N', font=font, fill=GOLD)

    return img


base = make(1024)
base.resize((512, 512), Image.LANCZOS).save('public/icon-512.png')
base.resize((192, 192), Image.LANCZOS).save('public/icon-192.png')
base.resize((180, 180), Image.LANCZOS).save('public/apple-touch-icon.png')
print('ícones gerados: 512, 192, apple-touch (180)')

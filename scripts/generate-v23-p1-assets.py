"""Generate recreated v2.3 Phase 2 (P1) STR, fxtex, and WAV assets.

Covers review doc section 4, Phase 2 (items 8-12):
  8. Priest: str_sanctuary (ID 83), tex_safetywall, priest_sanctuary.wav, priest_safetywall.wav
  9. Sage / Assassin: str_earthspike (ID 79/142), str_earthhit (ID 147), str_grimtooth (ID 123/132),
     wizard_earthspike.wav, assasin_grimtooth.wav
 10. Knight / Crusader: str_brandish (ID 70/144), str_bowling (ID 149), str_pierce (ID 148),
     str_shield_charge (ID 246), knight_brandish_spear.wav, knight_bowling_bash.wav,
     knight_pierce.wav, cru_shield_charge.wav
 11. Bard / Dancer (5 songs): tex_song_ground, tex_music_note1, tex_music_note2,
     bard_dissonance.wav, bard_lullaby.wav, bard_lokis_veil.wav, bard_drum.wav, bard_siegfried.wav
 12. Sage / Assassin ground fields: tex_rune_volcano, tex_rune_deluge, tex_rune_venom,
     str_venomdust (ID 124), assasin_poisonreact.wav
"""
from pathlib import Path
import json
import math
import random
import struct
import wave
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "client" / "assets"
STR_DIR = ASSETS / "str"
FXTEX_DIR = ASSETS / "fxtex"
SOUNDS_DIR = ASSETS / "sounds"
MANIFEST_PATH = ASSETS / "manifest.json"


def ensure_dir(path: Path):
    path.mkdir(parents=True, exist_ok=True)


def make_key(f, w, h, a=0.0, c=(255, 255, 255, 255), pos=(320, 240), add=True, t=0):
    hw, hh = w / 2.0, h / 2.0
    return {
        "f": f,
        "t": t,
        "pos": [pos[0], pos[1]],
        "xy": [-hw, hw, hw, -hw, -hh, -hh, hh, hh],
        "uv": [0, 0, 1, 1, 0, 0, 1, 1],
        "a": a,
        "c": list(c),
        "ani": 0,
        "af": 0,
        "d": 0,
        "add": add,
    }


def make_span(f0, f1, w0, h0, w1, h1, a0, a1, c0, c1, pos0=(320, 240), pos1=(320, 240), add=True):
    dt = max(1, f1 - f0)
    k0 = make_key(f0, w0, h0, a0, c0, pos0, add=add, t=0)
    dw = (w1 - w0) / dt
    dh = (h1 - h0) / dt
    hw, hh = dw / 2.0, dh / 2.0
    k1 = {
        "f": f0,
        "t": 1,
        "pos": [(pos1[0] - pos0[0]) / dt, (pos1[1] - pos0[1]) / dt],
        "xy": [-hw, hw, hw, -hw, -hh, -hh, hh, hh],
        "uv": [0, 0, 0, 0, 0, 0, 0, 0],
        "a": (a1 - a0) / dt,
        "c": [(c1[i] - c0[i]) / dt for i in range(4)],
        "ani": 0,
        "af": 0,
        "d": 0,
        "add": add,
    }
    return [k0, k1]


def write_str(name: str, fps: int, max_key: int, layers: list):
    out = STR_DIR / name
    ensure_dir(out)
    data = {"fps": fps, "maxKey": max_key, "layers": layers}
    (out / "str.json").write_text(json.dumps(data, separators=(",", ":")))


# ---------------------------------------------------------------------------
# Item 8: Priest — str_sanctuary (ID 83) + tex_safetywall
# ---------------------------------------------------------------------------
def gen_str_sanctuary():
    out = STR_DIR / "str_sanctuary"
    ensure_dir(out)
    size = 256
    cx = cy = size / 2.0

    # t0.png: ornate golden-white holy sanctuary painted magic circle
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Soft golden base aura
    for r in range(118, 10, -4):
        a = int(38 * (1 - r / 118.0))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 240, 175, a))
    # Outer double ring
    d.ellipse([cx - 114, cy - 114, cx + 114, cy + 114], outline=(255, 232, 145, 220), width=4)
    d.ellipse([cx - 102, cy - 102, cx + 102, cy + 102], outline=(255, 250, 210, 180), width=2)
    # 8-pointed holy star / stained-glass petals
    for i in range(8):
        ang = i * math.pi / 4.0
        ang2 = ang + math.pi / 8.0
        x1, y1 = cx + math.cos(ang) * 100, cy + math.sin(ang) * 100
        x2, y2 = cx + math.cos(ang2) * 52, cy + math.sin(ang2) * 52
        ang3 = ang - math.pi / 8.0
        x3, y3 = cx + math.cos(ang3) * 52, cy + math.sin(ang3) * 52
        d.polygon([(cx, cy), (x3, y3), (x1, y1), (x2, y2)], outline=(255, 244, 185, 210), fill=(255, 236, 160, 55))
    # Inner holy cross
    d.rectangle([cx - 10, cy - 72, cx + 10, cy + 72], fill=(255, 252, 225, 215))
    d.rectangle([cx - 72, cy - 10, cx + 72, cy + 10], fill=(255, 252, 225, 215))
    d.ellipse([cx - 32, cy - 32, cx + 32, cy + 32], outline=(255, 255, 240, 230), width=3)
    # Rune dots around outer band
    for i in range(16):
        ang = i * math.pi / 8.0
        rx, ry = cx + math.cos(ang) * 108, cy + math.sin(ang) * 108
        d.ellipse([rx - 3, ry - 3, rx + 3, ry + 3], fill=(255, 255, 230, 220))
    img = img.filter(ImageFilter.GaussianBlur(0.7))
    img.save(out / "t0.png")

    # t1.png: soft rising holy cross-light halo
    img1 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    for r in range(96, 8, -4):
        a = int(60 * (1 - r / 96.0))
        d1.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 250, 210, a))
    for i in range(12):
        ang = i * math.pi / 6.0
        x1, y1 = cx + math.cos(ang) * 28, cy + math.sin(ang) * 28
        x2, y2 = cx + math.cos(ang) * 116, cy + math.sin(ang) * 116
        d1.line([(x1, y1), (x2, y2)], fill=(255, 245, 190, 145), width=4)
    img1 = img1.filter(ImageFilter.GaussianBlur(2.0))
    img1.save(out / "t1.png")

    # 8s at 20fps = 160 frames (played once for full sanctuary duration)
    layers = [
        {
            "textures": ["t0.png"],
            "keys": (
                make_span(0, 14, 60, 42, 260, 180, 0.0, 0.25, (255, 250, 220, 40), (255, 250, 220, 235))
                + make_span(14, 140, 260, 180, 265, 184, 0.25, 1.4, (255, 250, 220, 235), (255, 245, 200, 220))
                + make_span(140, 160, 265, 184, 290, 200, 1.4, 1.6, (255, 245, 200, 220), (255, 245, 200, 0))
            ),
        },
        {
            "textures": ["t1.png"],
            "keys": (
                make_span(0, 16, 40, 40, 220, 160, 0.0, -0.3, (255, 255, 230, 0), (255, 255, 230, 170))
                + make_span(16, 140, 220, 160, 230, 168, -0.3, -1.8, (255, 255, 230, 170), (255, 248, 210, 140))
                + make_span(140, 160, 230, 168, 250, 180, -1.8, -2.1, (255, 248, 210, 140), (255, 248, 210, 0))
            ),
        },
    ]
    write_str("str_sanctuary", 20, 160, layers)


def gen_tex_safetywall():
    ensure_dir(FXTEX_DIR)
    w, h = 128, 128
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    for y in range(h):
        ny = y / float(h - 1)
        # Stronger glow at bottom & top rim, translucent pink-white body
        vert = math.sin(ny * math.pi)
        rim = math.exp(-((ny - 0.08) / 0.06) ** 2) + math.exp(-((ny - 0.92) / 0.06) ** 2)
        for x in range(w):
            nx = x / float(w)
            stripe = 0.65 + 0.35 * math.sin(nx * 2 * math.pi * 6)
            a = min(255, int((115 * vert * stripe + 110 * rim)))
            r = 255
            g = min(255, int(205 + 45 * rim))
            b = min(255, int(235 + 20 * rim))
            px[x, y] = (r, g, b, a)
    img = img.filter(ImageFilter.GaussianBlur(0.8))
    img.save(FXTEX_DIR / "tex_safetywall.png")


# ---------------------------------------------------------------------------
# Item 9: Sage earth_spike / heavens_drive + Assassin grimtooth
# ---------------------------------------------------------------------------
def draw_rock_spike(d, cx, base_y, width, height, palette):
    """Draw a 3D-shaded faceted spike (QuadHorn style) with left lit, right shadow."""
    dark, mid, lit, rim = palette
    tip = (cx, base_y - height)
    bl = (cx - width * 0.5, base_y)
    br = (cx + width * 0.5, base_y)
    bm = (cx + width * 0.06, base_y + width * 0.14)
    # Left facet (lit)
    d.polygon([tip, bl, bm], fill=lit)
    # Right facet (shadow)
    d.polygon([tip, bm, br], fill=dark)
    # Center ridge highlight
    d.line([tip, bm], fill=rim, width=2)
    d.line([tip, bl], fill=mid, width=1)


def gen_str_earthspike():
    out = STR_DIR / "str_earthspike"
    ensure_dir(out)
    size = 256
    cx, base_y = size / 2.0, size * 0.82
    pal = ((98, 68, 42, 245), (146, 108, 68, 250), (195, 152, 104, 250), (238, 212, 168, 245))

    # t0.png: cluster of 3 central 3D faceted rock horns
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    draw_rock_spike(d, cx - 34, base_y - 4, 42, 118, pal)
    draw_rock_spike(d, cx + 34, base_y - 2, 44, 126, pal)
    draw_rock_spike(d, cx, base_y + 8, 58, 178, pal)
    img.save(out / "t0.png")

    # t1.png: outer flanking rock spikes + flying rock shards
    img1 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    draw_rock_spike(d1, cx - 64, base_y + 2, 34, 86, pal)
    draw_rock_spike(d1, cx + 64, base_y + 4, 34, 92, pal)
    rng = random.Random(79)
    for _ in range(16):
        rx = cx + rng.uniform(-85, 85)
        ry = base_y - rng.uniform(18, 130)
        rs = rng.uniform(4, 10)
        d1.polygon([(rx, ry - rs), (rx + rs, ry), (rx + rs * 0.3, ry + rs), (rx - rs * 0.8, ry + rs * 0.4)], fill=(175, 138, 96, 225))
    img1.save(out / "t1.png")

    # t2.png: cracked earth ground burst ring
    img2 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(img2)
    cy2 = size / 2.0
    d2.ellipse([cx - 96, cy2 - 58, cx + 96, cy2 + 58], outline=(165, 125, 78, 210), width=6)
    for i in range(10):
        ang = i * math.pi / 5.0
        x1, y1 = cx + math.cos(ang) * 26, cy2 + math.sin(ang) * 16
        x2, y2 = cx + math.cos(ang) * 104, cy2 + math.sin(ang) * 62
        d2.line([(x1, y1), (x2, y2)], fill=(120, 86, 52, 200), width=3)
    img2 = img2.filter(ImageFilter.GaussianBlur(1.0))
    img2.save(out / "t2.png")

    layers = [
        {
            "textures": ["t2.png"],
            "keys": (
                make_span(0, 6, 40, 26, 170, 105, 0, 0, (255, 240, 210, 220), (255, 230, 195, 210), (320, 250), (320, 250), add=False)
                + make_span(6, 22, 170, 105, 195, 120, 0, 0, (255, 230, 195, 210), (200, 170, 130, 0), (320, 250), (320, 250), add=False)
            ),
        },
        {
            "textures": ["t0.png"],
            "keys": (
                make_span(0, 5, 110, 20, 150, 165, 0, 0, (255, 255, 255, 255), (255, 255, 255, 255), (320, 258), (320, 196), add=False)
                + make_span(5, 14, 150, 165, 154, 170, 0, 0, (255, 255, 255, 255), (240, 230, 215, 240), (320, 196), (320, 194), add=False)
                + make_span(14, 22, 154, 170, 140, 110, 0, 0, (240, 230, 215, 240), (210, 190, 160, 0), (320, 194), (320, 228), add=False)
            ),
        },
        {
            "textures": ["t1.png"],
            "keys": (
                make_span(2, 8, 95, 25, 160, 150, 0, 0, (255, 255, 255, 230), (255, 255, 255, 240), (320, 254), (320, 200), add=False)
                + make_span(8, 22, 160, 150, 172, 135, 0, 0, (255, 255, 255, 240), (210, 190, 160, 0), (320, 200), (320, 218), add=False)
            ),
        },
    ]
    write_str("str_earthspike", 30, 22, layers)


def gen_str_earthhit():
    out = STR_DIR / "str_earthhit"
    ensure_dir(out)
    size = 192
    cx = cy = size / 2.0
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for r in range(72, 8, -4):
        a = int(110 * (1 - r / 72.0))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(235, 195, 130, a))
    rng = random.Random(147)
    for _ in range(14):
        ang = rng.uniform(0, 2 * math.pi)
        rad = rng.uniform(28, 80)
        x, y = cx + math.cos(ang) * rad, cy + math.sin(ang) * rad
        s = rng.uniform(6, 14)
        d.polygon([(x, y - s), (x + s * 0.8, y), (x, y + s * 0.7), (x - s * 0.9, y + s * 0.2)], fill=(210, 165, 105, 235))
    img = img.filter(ImageFilter.GaussianBlur(0.8))
    img.save(out / "t0.png")

    layers = [
        {
            "textures": ["t0.png"],
            "keys": (
                make_span(0, 5, 36, 36, 128, 128, 0.0, 0.4, (255, 240, 210, 245), (255, 225, 175, 230))
                + make_span(5, 14, 128, 128, 160, 160, 0.4, 0.9, (255, 225, 175, 230), (200, 150, 95, 0))
            ),
        }
    ]
    write_str("str_earthhit", 30, 14, layers)


def gen_str_grimtooth():
    out = STR_DIR / "str_grimtooth"
    ensure_dir(out)
    size = 256
    cx, base_y = size / 2.0, size * 0.84
    pal = ((32, 18, 48, 250), (78, 42, 112, 250), (145, 92, 195, 250), (225, 185, 255, 255))

    # t0.png: 3 jagged obsidian-violet shadow blades erupting from the ground
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    draw_rock_spike(d, cx - 32, base_y - 2, 32, 116, pal)
    draw_rock_spike(d, cx + 32, base_y - 2, 32, 122, pal)
    draw_rock_spike(d, cx, base_y + 6, 44, 186, pal)
    img.save(out / "t0.png")

    # t1.png: violet shadow energy slash aura
    img1 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    for r in range(74, 8, -4):
        a = int(85 * (1 - r / 74.0))
        d1.ellipse([cx - r, base_y - 52 - r * 0.7, cx + r, base_y - 52 + r * 0.7], fill=(165, 95, 230, a))
    img1 = img1.filter(ImageFilter.GaussianBlur(2.0))
    img1.save(out / "t1.png")

    layers = [
        {
            "textures": ["t1.png"],
            "keys": (
                make_span(0, 6, 50, 30, 145, 130, 0, 0, (210, 155, 255, 210), (180, 115, 240, 180), (320, 240), (320, 210))
                + make_span(6, 16, 145, 130, 165, 145, 0, 0, (180, 115, 240, 180), (120, 60, 180, 0), (320, 210), (320, 200))
            ),
        },
        {
            "textures": ["t0.png"],
            "keys": (
                make_span(0, 4, 90, 18, 132, 162, 0, 0, (255, 255, 255, 255), (255, 255, 255, 255), (320, 256), (320, 198), add=False)
                + make_span(4, 11, 132, 162, 136, 166, 0, 0, (255, 255, 255, 255), (235, 210, 255, 245), (320, 198), (320, 196), add=False)
                + make_span(11, 16, 136, 166, 120, 100, 0, 0, (235, 210, 255, 245), (150, 90, 210, 0), (320, 196), (320, 230), add=False)
            ),
        },
    ]
    write_str("str_grimtooth", 30, 16, layers)


# ---------------------------------------------------------------------------
# Item 10: Knight / Crusader STRs
# ---------------------------------------------------------------------------
def gen_str_brandish():
    out = STR_DIR / "str_brandish"
    ensure_dir(out)
    size = 256
    cx = cy = size / 2.0

    # t0.png: wide sweeping silvery-blue crescent spear slash (ID 70)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for w, col in [(24, (140, 195, 255, 110)), (14, (205, 232, 255, 200)), (6, (255, 255, 255, 250))]:
        d.arc([cx - 108, cy - 82, cx + 108, cy + 82], start=200, end=345, fill=col, width=w)
    img = img.filter(ImageFilter.GaussianBlur(1.4))
    img.save(out / "t0.png")

    # t1.png: caster spin shockwave ring (ID 144 brandish2)
    img1 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    d1.ellipse([cx - 102, cy - 68, cx + 102, cy + 68], outline=(185, 220, 255, 200), width=8)
    d1.ellipse([cx - 84, cy - 56, cx + 84, cy + 56], outline=(255, 255, 255, 220), width=3)
    img1 = img1.filter(ImageFilter.GaussianBlur(1.2))
    img1.save(out / "t1.png")

    layers = [
        {
            "textures": ["t1.png"],
            "keys": (
                make_span(0, 6, 70, 48, 220, 150, 0.0, 0.8, (220, 240, 255, 230), (190, 225, 255, 210))
                + make_span(6, 15, 220, 150, 265, 180, 0.8, 1.6, (190, 225, 255, 210), (160, 210, 255, 0))
            ),
        },
        {
            "textures": ["t0.png"],
            "keys": (
                make_span(1, 7, 110, 80, 255, 195, -0.5, 0.4, (255, 255, 255, 255), (225, 242, 255, 245))
                + make_span(7, 15, 255, 195, 285, 215, 0.4, 0.9, (225, 242, 255, 245), (180, 220, 255, 0))
            ),
        },
    ]
    write_str("str_brandish", 30, 15, layers)


def gen_str_bowling():
    out = STR_DIR / "str_bowling"
    ensure_dir(out)
    size = 256
    cx = cy = size / 2.0

    # t0.png: golden-white heavy impact starburst (ID 149)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for i in range(12):
        ang = i * math.pi / 6.0
        r_out = 114 if i % 2 == 0 else 78
        x1, y1 = cx + math.cos(ang) * r_out, cy + math.sin(ang) * r_out
        x2, y2 = cx + math.cos(ang + 0.14) * 26, cy + math.sin(ang + 0.14) * 26
        x3, y3 = cx + math.cos(ang - 0.14) * 26, cy + math.sin(ang - 0.14) * 26
        d.polygon([(x1, y1), (x2, y2), (cx, cy), (x3, y3)], fill=(255, 232, 165, 225))
    for r in range(44, 4, -4):
        a = int(180 * (1 - r / 44.0))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 252, 235, a))
    img = img.filter(ImageFilter.GaussianBlur(1.2))
    img.save(out / "t0.png")

    # t1.png: kinetic double shockwave ring
    img1 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    d1.ellipse([cx - 108, cy - 108, cx + 108, cy + 108], outline=(255, 210, 120, 215), width=10)
    d1.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], outline=(255, 248, 220, 230), width=4)
    img1 = img1.filter(ImageFilter.GaussianBlur(1.5))
    img1.save(out / "t1.png")

    layers = [
        {
            "textures": ["t1.png"],
            "keys": (
                make_span(0, 6, 48, 48, 215, 180, 0.0, 0.5, (255, 235, 185, 245), (255, 220, 150, 220))
                + make_span(6, 15, 215, 180, 260, 215, 0.5, 1.1, (255, 220, 150, 220), (255, 190, 110, 0))
            ),
        },
        {
            "textures": ["t0.png"],
            "keys": (
                make_span(0, 5, 55, 55, 195, 195, 0.0, -0.4, (255, 255, 245, 255), (255, 240, 200, 240))
                + make_span(5, 14, 195, 195, 225, 225, -0.4, -0.9, (255, 240, 200, 240), (255, 215, 150, 0))
            ),
        },
    ]
    write_str("str_bowling", 30, 15, layers)


def gen_str_pierce():
    out = STR_DIR / "str_pierce"
    ensure_dir(out)
    size = 256
    cx = cy = size / 2.0

    # t0.png: sharp multi-lance piercing thrust beams (ID 148)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for dy, w, col in [(0, 16, (255, 255, 255, 245)), (-22, 9, (195, 230, 255, 210)), (22, 9, (195, 230, 255, 210))]:
        d.polygon([(18, cy + dy), (cx + 108, cy + dy - w * 0.5), (size - 10, cy + dy), (cx + 108, cy + dy + w * 0.5)], fill=col)
    # Piercing star flash at tip
    tx = cx + 66
    d.polygon([(tx, cy - 36), (tx + 12, cy), (tx, cy + 36), (tx - 12, cy)], fill=(255, 255, 255, 240))
    d.polygon([(tx - 36, cy), (tx, cy + 12), (tx + 36, cy), (tx, cy - 12)], fill=(255, 255, 255, 240))
    img = img.filter(ImageFilter.GaussianBlur(0.9))
    img.save(out / "t0.png")

    layers = [
        {
            "textures": ["t0.png"],
            "keys": (
                make_span(0, 4, 80, 42, 185, 88, 0, 0, (255, 255, 255, 255), (225, 242, 255, 245))
                + make_span(4, 11, 185, 88, 215, 74, 0, 0, (225, 242, 255, 245), (170, 215, 255, 0))
            ),
        }
    ]
    write_str("str_pierce", 30, 11, layers)


def gen_str_shield_charge():
    out = STR_DIR / "str_shield_charge"
    ensure_dir(out)
    size = 256
    cx = cy = size / 2.0

    # t0.png: radiant golden-white shield crest impact (ID 246)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pts = [(cx, cy - 92), (cx + 72, cy - 52), (cx + 58, cy + 38), (cx, cy + 94), (cx - 58, cy + 38), (cx - 72, cy - 52)]
    d.polygon(pts, fill=(255, 238, 175, 130), outline=(255, 248, 215, 245))
    d.line([(cx, cy - 72), (cx, cy + 72)], fill=(255, 255, 240, 235), width=8)
    d.line([(cx - 48, cy - 12), (cx + 48, cy - 12)], fill=(255, 255, 240, 235), width=8)
    img = img.filter(ImageFilter.GaussianBlur(1.2))
    img.save(out / "t0.png")

    # t1.png: forward kinetic golden shockwave ring
    img1 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    d1.ellipse([cx - 104, cy - 104, cx + 104, cy + 104], outline=(255, 232, 155, 225), width=12)
    d1.ellipse([cx - 78, cy - 78, cx + 78, cy + 78], outline=(255, 252, 230, 210), width=5)
    img1 = img1.filter(ImageFilter.GaussianBlur(1.5))
    img1.save(out / "t1.png")

    layers = [
        {
            "textures": ["t1.png"],
            "keys": (
                make_span(0, 6, 52, 52, 210, 210, 0.0, 0.3, (255, 245, 200, 240), (255, 232, 165, 215))
                + make_span(6, 15, 210, 210, 250, 250, 0.3, 0.7, (255, 232, 165, 215), (255, 215, 130, 0))
            ),
        },
        {
            "textures": ["t0.png"],
            "keys": (
                make_span(0, 5, 70, 70, 175, 175, 0, 0, (255, 255, 245, 255), (255, 245, 205, 240))
                + make_span(5, 14, 175, 175, 195, 195, 0, 0, (255, 245, 205, 240), (255, 225, 155, 0))
            ),
        },
    ]
    write_str("str_shield_charge", 30, 15, layers)


# ---------------------------------------------------------------------------
# Item 11: Bard / Dancer shared song-aura textures
# ---------------------------------------------------------------------------
def gen_bard_textures():
    ensure_dir(FXTEX_DIR)

    # tex_song_ground.png: white-alpha musical ring with staff lines & treble dots (tinted per song)
    size = 256
    cx = cy = size / 2.0
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for r, w, a in [(116, 4, 210), (104, 2, 160), (92, 2, 140), (80, 2, 120), (54, 3, 130)]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, a), width=w)
    for i in range(12):
        ang = i * math.pi / 6.0
        rx, ry = cx + math.cos(ang) * 98, cy + math.sin(ang) * 98
        d.ellipse([rx - 5, ry - 4, rx + 5, ry + 4], fill=(255, 255, 255, 220))
        sx, sy = cx + math.cos(ang) * 114, cy + math.sin(ang) * 114
        d.line([(rx, ry), (sx, sy)], fill=(255, 255, 255, 190), width=2)
    img = img.filter(ImageFilter.GaussianBlur(0.8))
    img.save(FXTEX_DIR / "tex_song_ground.png")

    # tex_music_note1.png: single eighth note (white-alpha for per-song tinting)
    n1 = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    dn1 = ImageDraw.Draw(n1)
    dn1.ellipse([16, 38, 34, 54], fill=(255, 255, 255, 255))
    dn1.rectangle([30, 12, 35, 46], fill=(255, 255, 255, 255))
    dn1.polygon([(34, 12), (50, 20), (46, 28), (34, 21)], fill=(255, 255, 255, 250))
    n1 = n1.filter(ImageFilter.GaussianBlur(0.5))
    n1.save(FXTEX_DIR / "tex_music_note1.png")

    # tex_music_note2.png: beamed double eighth note
    n2 = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    dn2 = ImageDraw.Draw(n2)
    dn2.ellipse([10, 40, 26, 54], fill=(255, 255, 255, 255))
    dn2.ellipse([34, 34, 50, 48], fill=(255, 255, 255, 255))
    dn2.rectangle([22, 16, 26, 46], fill=(255, 255, 255, 255))
    dn2.rectangle([46, 10, 50, 40], fill=(255, 255, 255, 255))
    dn2.polygon([(22, 16), (50, 10), (50, 18), (22, 24)], fill=(255, 255, 255, 255))
    n2 = n2.filter(ImageFilter.GaussianBlur(0.5))
    n2.save(FXTEX_DIR / "tex_music_note2.png")


# ---------------------------------------------------------------------------
# Item 12: Sage volcano / deluge + Assassin venom_dust ground runes & STR
# ---------------------------------------------------------------------------
def gen_ground_field_assets():
    ensure_dir(FXTEX_DIR)
    size = 256
    cx = cy = size / 2.0

    # tex_rune_volcano.png: fiery orange-red elemental rune circle
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for r in range(114, 12, -4):
        a = int(42 * (1 - r / 114.0))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 95, 25, a))
    d.ellipse([cx - 112, cy - 112, cx + 112, cy + 112], outline=(255, 130, 40, 225), width=5)
    d.ellipse([cx - 94, cy - 94, cx + 94, cy + 94], outline=(255, 195, 85, 185), width=2)
    # 6-point flame star
    for off in (0.0, math.pi / 3.0):
        pts = [(cx + math.cos(off + i * 2 * math.pi / 3.0) * 94, cy + math.sin(off + i * 2 * math.pi / 3.0) * 94) for i in range(3)]
        d.polygon(pts, outline=(255, 165, 65, 210))
    img = img.filter(ImageFilter.GaussianBlur(0.9))
    img.save(FXTEX_DIR / "tex_rune_volcano.png")

    # tex_rune_deluge.png: aqua-blue concentric water-wave rune circle
    img2 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(img2)
    for r in range(114, 12, -4):
        a = int(40 * (1 - r / 114.0))
        d2.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(70, 175, 255, a))
    for r, w, a in [(112, 5, 220), (88, 3, 185), (64, 3, 160), (40, 2, 145)]:
        d2.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(135, 220, 255, a), width=w)
    for i in range(8):
        ang = i * math.pi / 4.0
        x1, y1 = cx + math.cos(ang) * 40, cy + math.sin(ang) * 40
        x2, y2 = cx + math.cos(ang + 0.35) * 110, cy + math.sin(ang + 0.35) * 110
        d2.line([(x1, y1), (x2, y2)], fill=(175, 235, 255, 170), width=3)
    img2 = img2.filter(ImageFilter.GaussianBlur(1.0))
    img2.save(FXTEX_DIR / "tex_rune_deluge.png")

    # tex_rune_venom.png: toxic violet-green mist circle
    img3 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d3 = ImageDraw.Draw(img3)
    rng = random.Random(171)
    for _ in range(28):
        ang = rng.uniform(0, 2 * math.pi)
        rad = rng.uniform(10, 86)
        x, y = cx + math.cos(ang) * rad, cy + math.sin(ang) * rad
        rr = rng.uniform(18, 38)
        col = (165, 95, 220, 62) if rng.random() < 0.65 else (110, 215, 125, 52)
        d3.ellipse([x - rr, y - rr, x + rr, y + rr], fill=col)
    d3.ellipse([cx - 108, cy - 108, cx + 108, cy + 108], outline=(185, 125, 240, 195), width=4)
    img3 = img3.filter(ImageFilter.GaussianBlur(2.2))
    img3.save(FXTEX_DIR / "tex_rune_venom.png")

    # str_venomdust (ID 124): billowing toxic purple-green cloud burst
    out = STR_DIR / "str_venomdust"
    ensure_dir(out)
    img3.save(out / "t0.png")
    layers = [
        {
            "textures": ["t0.png"],
            "keys": (
                make_span(0, 8, 60, 45, 210, 160, 0.0, 0.3, (220, 180, 255, 210), (195, 145, 245, 200))
                + make_span(8, 22, 210, 160, 245, 185, 0.3, 0.7, (195, 145, 245, 200), (160, 110, 215, 0))
            ),
        }
    ]
    write_str("str_venomdust", 24, 22, layers)


# ---------------------------------------------------------------------------
# Procedural WAV synthesis (22050 Hz, 16-bit mono)
# ---------------------------------------------------------------------------
def write_wav(name: str, samples: list, sr: int = 22050):
    ensure_dir(SOUNDS_DIR)
    path = SOUNDS_DIR / name
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s))
            frames.extend(struct.pack("<h", int(v * 32767)))
        wf.writeframes(bytes(frames))


def gen_sounds():
    sr = 22050
    rng = random.Random(2301)

    # 1. priest_sanctuary.wav: warm angelic chord + shimmer
    n = int(sr * 1.1)
    s = []
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.08) * math.exp(-t * 2.2)
        val = (
            0.35 * math.sin(2 * math.pi * 523.25 * t)
            + 0.30 * math.sin(2 * math.pi * 659.25 * t)
            + 0.25 * math.sin(2 * math.pi * 783.99 * t)
            + 0.15 * math.sin(2 * math.pi * 1046.5 * t)
        )
        s.append(val * env * 0.7)
    write_wav("priest_sanctuary.wav", s, sr)

    # 2. priest_safetywall.wav: crystalline barrier chime
    n = int(sr * 0.65)
    s = []
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.02) * math.exp(-t * 4.5)
        f = 880 + 440 * math.exp(-t * 6.0)
        val = 0.55 * math.sin(2 * math.pi * f * t) + 0.3 * math.sin(2 * math.pi * f * 1.5 * t)
        s.append(val * env * 0.65)
    write_wav("priest_safetywall.wav", s, sr)

    # 3. wizard_earthspike.wav: deep earth crack + rock eruption rumble
    n = int(sr * 0.7)
    s = []
    lp = 0.0
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.015) * math.exp(-t * 4.2)
        noise = rng.uniform(-1, 1)
        lp = lp * 0.86 + noise * 0.14
        rumble = math.sin(2 * math.pi * (95 - 40 * t) * t)
        crack = noise * math.exp(-t * 18.0) * 0.6
        s.append((0.65 * lp + 0.45 * rumble + crack) * env * 0.85)
    write_wav("wizard_earthspike.wav", s, sr)

    # 4. assasin_grimtooth.wav: sharp shadow blade hiss + pierce
    n = int(sr * 0.45)
    s = []
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.01) * math.exp(-t * 7.5)
        hiss = rng.uniform(-1, 1) * 0.45
        blade = math.sin(2 * math.pi * (1400 - 900 * t) * t) * 0.5
        s.append((hiss + blade) * env * 0.75)
    write_wav("assasin_grimtooth.wav", s, sr)

    # 5. knight_brandish_spear.wav: heavy whoosh + metallic sweep
    n = int(sr * 0.55)
    s = []
    lp = 0.0
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.03) * math.exp(-t * 5.0)
        noise = rng.uniform(-1, 1)
        lp = lp * 0.75 + noise * 0.25
        sweep = math.sin(2 * math.pi * (520 - 300 * t) * t) * 0.4
        s.append((0.7 * lp + sweep) * env * 0.8)
    write_wav("knight_brandish_spear.wav", s, sr)

    # 6. knight_bowling_bash.wav: heavy impact smash + resonant boom
    n = int(sr * 0.5)
    s = []
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.01) * math.exp(-t * 6.5)
        boom = math.sin(2 * math.pi * (140 - 70 * t) * t) * 0.7
        hit = rng.uniform(-1, 1) * math.exp(-t * 14.0) * 0.6
        s.append((boom + hit) * env * 0.85)
    write_wav("knight_bowling_bash.wav", s, sr)

    # 7. knight_pierce.wav: crisp fast lance thrust
    n = int(sr * 0.3)
    s = []
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.008) * math.exp(-t * 11.0)
        val = 0.55 * math.sin(2 * math.pi * (950 - 500 * t) * t) + 0.4 * rng.uniform(-1, 1)
        s.append(val * env * 0.75)
    write_wav("knight_pierce.wav", s, sr)

    # 8. cru_shield_charge.wav: metallic shield bash + bright ring
    n = int(sr * 0.5)
    s = []
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.01) * math.exp(-t * 6.0)
        clang = 0.45 * math.sin(2 * math.pi * 620 * t) + 0.35 * math.sin(2 * math.pi * 930 * t)
        thud = 0.5 * math.sin(2 * math.pi * (160 - 80 * t) * t)
        s.append((clang + thud) * env * 0.75)
    write_wav("cru_shield_charge.wav", s, sr)

    # 9-13. Bard / Dancer 5 song sounds
    # bard_dissonance.wav: clashing tritone pluck
    n = int(sr * 0.6)
    s = [
        (0.45 * math.sin(2 * math.pi * 440 * (i / sr)) + 0.45 * math.sin(2 * math.pi * 622.25 * (i / sr)))
        * min(1.0, (i / sr) / 0.02) * math.exp(-(i / sr) * 4.5) * 0.65
        for i in range(n)
    ]
    write_wav("bard_dissonance.wav", s, sr)

    # bard_lullaby.wav: gentle music-box arpeggio
    n = int(sr * 0.9)
    notes = [(0.0, 523.25), (0.18, 659.25), (0.36, 783.99), (0.54, 659.25)]
    s = []
    for i in range(n):
        t = i / sr
        val = 0.0
        for t0, f in notes:
            if t >= t0:
                dt = t - t0
                val += 0.4 * math.sin(2 * math.pi * f * dt) * math.exp(-dt * 5.0)
        s.append(val * 0.65)
    write_wav("bard_lullaby.wav", s, sr)

    # bard_lokis_veil.wav: eerie minor chord hum
    n = int(sr * 0.85)
    s = []
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.06) * math.exp(-t * 2.8)
        val = (
            0.4 * math.sin(2 * math.pi * 293.66 * t)
            + 0.35 * math.sin(2 * math.pi * 349.23 * t)
            + 0.3 * math.sin(2 * math.pi * 440.0 * t)
        )
        s.append(val * env * 0.65)
    write_wav("bard_lokis_veil.wav", s, sr)

    # bard_drum.wav: double war-drum beat
    n = int(sr * 0.7)
    s = []
    for i in range(n):
        t = i / sr
        val = 0.0
        for t0 in (0.0, 0.22):
            if t >= t0:
                dt = t - t0
                f = 130 * math.exp(-dt * 6.0) + 55
                val += 0.75 * math.sin(2 * math.pi * f * dt) * math.exp(-dt * 7.0)
        s.append(val * 0.8)
    write_wav("bard_drum.wav", s, sr)

    # bard_siegfried.wav: heroic brass-like fifth chord
    n = int(sr * 0.85)
    s = []
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.05) * math.exp(-t * 2.6)
        val = (
            0.4 * math.sin(2 * math.pi * 392.0 * t)
            + 0.35 * math.sin(2 * math.pi * 587.33 * t)
            + 0.25 * math.sin(2 * math.pi * 783.99 * t)
        )
        s.append(val * env * 0.68)
    write_wav("bard_siegfried.wav", s, sr)

    # 14. assasin_poisonreact.wav: bubbling toxic hiss
    n = int(sr * 0.65)
    s = []
    lp = 0.0
    for i in range(n):
        t = i / sr
        env = min(1.0, t / 0.03) * math.exp(-t * 3.8)
        noise = rng.uniform(-1, 1)
        lp = lp * 0.72 + noise * 0.28
        bub = 0.3 * math.sin(2 * math.pi * (380 + 180 * math.sin(2 * math.pi * 14 * t)) * t)
        s.append((0.6 * lp + bub) * env * 0.7)
    write_wav("assasin_poisonreact.wav", s, sr)


def update_manifest():
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

    new_strs = [
        "str_sanctuary",
        "str_earthspike",
        "str_earthhit",
        "str_grimtooth",
        "str_brandish",
        "str_bowling",
        "str_pierce",
        "str_shield_charge",
        "str_venomdust",
    ]
    for name in new_strs:
        manifest["str"][name] = f"str/{name}/str.json"

    new_fxtex = [
        "tex_safetywall",
        "tex_song_ground",
        "tex_music_note1",
        "tex_music_note2",
        "tex_rune_volcano",
        "tex_rune_deluge",
        "tex_rune_venom",
    ]
    for name in new_fxtex:
        manifest["fxTextures"][name] = f"fxtex/{name}.png"

    new_sounds = [
        "priest_sanctuary",
        "priest_safetywall",
        "wizard_earthspike",
        "assasin_grimtooth",
        "knight_brandish_spear",
        "knight_bowling_bash",
        "knight_pierce",
        "cru_shield_charge",
        "bard_dissonance",
        "bard_lullaby",
        "bard_lokis_veil",
        "bard_drum",
        "bard_siegfried",
        "assasin_poisonreact",
    ]
    for name in new_sounds:
        manifest["sounds"][name] = f"sounds/{name}.wav"

    # Keep pretty-printed with 2-space indent!
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main():
    gen_str_sanctuary()
    gen_tex_safetywall()
    gen_str_earthspike()
    gen_str_earthhit()
    gen_str_grimtooth()
    gen_str_brandish()
    gen_str_bowling()
    gen_str_pierce()
    gen_str_shield_charge()
    gen_bard_textures()
    gen_ground_field_assets()
    gen_sounds()
    update_manifest()
    print("Generated all v2.3 P1 assets and updated manifest.json (pretty-printed).")


if __name__ == "__main__":
    main()

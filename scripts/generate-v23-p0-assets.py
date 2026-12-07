"""Generate recreated v2.3 Phase 1 (P0) STR, fxtex, and WAV assets.

NOTE: Recreated assets are superseded by converted official RO originals wherever
available (currently str_lord and str_magnus, converted from sdata.grf via
scripts/convert-grf-str.py). Assets not present in sdata.grf remain recreated
until an archive containing them is provided. Kept as schema reference.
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
    """Return a [t=0, t=1] keyframe pair interpolating linearly from f0 to f1."""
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


# ---------------------------------------------------------------------------
# 1. Wizard: str_stormgust (roBrowser ID 89)
# ---------------------------------------------------------------------------
def gen_str_stormgust():
    out = STR_DIR / "str_stormgust"
    ensure_dir(out)

    # t0.png: swirling ice-blue blizzard vortex spiral
    size = 256
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx = cy = size / 2.0
    for arm in range(5):
        base_ang = arm * (2 * math.pi / 5)
        pts = []
        for i in range(40):
            t = i / 39.0
            r = 16 + t * 104
            ang = base_ang + t * 3.4
            pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
        for i in range(len(pts) - 1):
            t = i / len(pts)
            alpha = int(210 * math.sin(t * math.pi))
            width = max(2, int(14 * math.sin(t * math.pi)))
            draw.line([pts[i], pts[i + 1]], fill=(170, 225, 255, alpha), width=width)
    # Soft icy core glow
    for r in range(60, 4, -4):
        a = int(45 * (1 - r / 60.0))
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(200, 240, 255, a))
    img = img.filter(ImageFilter.GaussianBlur(2.2))
    img.save(out / "t0.png")

    # t1.png: ring of ice shards & snowflakes
    img1 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    rng = random.Random(89)
    for _ in range(28):
        ang = rng.uniform(0, 2 * math.pi)
        rad = rng.uniform(32, 112)
        x = cx + math.cos(ang) * rad
        y = cy + math.sin(ang) * rad
        s = rng.uniform(5, 13)
        # 4-point ice crystal star
        col = (225, 245, 255, rng.randint(150, 245))
        d1.polygon([(x, y - s), (x + s * 0.35, y), (x, y + s), (x - s * 0.35, y)], fill=col)
        d1.polygon([(x - s, y), (x, y + s * 0.35), (x + s, y), (x, y - s * 0.35)], fill=col)
    img1 = img1.filter(ImageFilter.GaussianBlur(0.8))
    img1.save(out / "t1.png")

    # t2.png: outer frost gust ring
    img2 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(img2)
    for r, w, a in [(108, 8, 120), (96, 14, 70), (76, 6, 90)]:
        d2.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(150, 215, 255, a), width=w)
    img2 = img2.filter(ImageFilter.GaussianBlur(3.0))
    img2.save(out / "t2.png")

    # 60 fps, 90 frames (1.5s loop)
    layers = [
        {
            "tex": ["t2.png"],
            "keys": (
                make_span(0, 15, 180, 130, 340, 240, 0, 90, (180, 230, 255, 40), (190, 235, 255, 210))
                + make_span(15, 75, 340, 240, 360, 255, 90, 450, (190, 235, 255, 210), (180, 230, 255, 190))
                + make_span(75, 90, 360, 255, 390, 275, 450, 540, (180, 230, 255, 190), (180, 230, 255, 0))
            ),
        },
        {
            "tex": ["t0.png"],
            "keys": (
                make_span(0, 12, 120, 90, 290, 210, 0, -120, (200, 240, 255, 60), (210, 245, 255, 235))
                + make_span(12, 78, 290, 210, 310, 225, -120, -780, (210, 245, 255, 235), (200, 240, 255, 215))
                + make_span(78, 90, 310, 225, 260, 190, -780, -900, (200, 240, 255, 215), (200, 240, 255, 0))
            ),
        },
        {
            "tex": ["t0.png"],
            "keys": (
                make_span(0, 90, 220, 160, 250, 180, 45, 585, (160, 220, 255, 180), (160, 220, 255, 160), pos0=(320, 215), pos1=(320, 205))
            ),
        },
        {
            "tex": ["t1.png"],
            "keys": (
                make_span(0, 45, 240, 180, 320, 240, 0, -240, (235, 250, 255, 180), (235, 250, 255, 240), pos0=(320, 225), pos1=(320, 200))
                + make_span(45, 90, 320, 240, 350, 260, -240, -480, (235, 250, 255, 240), (235, 250, 255, 60), pos0=(320, 200), pos1=(320, 185))
            ),
        },
    ]
    (out / "str.json").write_text(json.dumps({"fps": 60, "maxKey": 90, "layers": layers}), "utf8")


# ---------------------------------------------------------------------------
# 2. Wizard: str_lord (Lord of Vermilion, roBrowser ID 90)
# ---------------------------------------------------------------------------
def gen_str_lord():
    out = STR_DIR / "str_lord"
    ensure_dir(out)

    # t0.png: golden-white vermilion storm circle
    size = 256
    img0 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d0 = ImageDraw.Draw(img0)
    cx = cy = size / 2.0
    for r, w, col in [
        (114, 6, (255, 215, 110, 190)),
        (102, 12, (255, 175, 70, 90)),
        (82, 4, (255, 245, 190, 210)),
        (56, 3, (255, 220, 130, 160)),
    ]:
        d0.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=w)
    # 8-point lightning star rays
    for i in range(8):
        ang = i * math.pi / 4.0
        x1 = cx + math.cos(ang) * 28
        y1 = cy + math.sin(ang) * 28
        x2 = cx + math.cos(ang) * 114
        y2 = cy + math.sin(ang) * 114
        d0.line([(x1, y1), (x2, y2)], fill=(255, 235, 160, 170), width=4)
    img0 = img0.filter(ImageFilter.GaussianBlur(1.8))
    img0.save(out / "t0.png")

    # t1.png: vertical jagged golden-white lightning bolt
    bw, bh = 128, 256
    img1 = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    rng = random.Random(90)
    pts = [(bw / 2.0, 4)]
    for y in range(20, bh - 8, 18):
        pts.append((bw / 2.0 + rng.uniform(-26, 26), y))
    pts.append((bw / 2.0, bh - 4))
    d1.line(pts, fill=(255, 190, 70, 150), width=14)
    d1.line(pts, fill=(255, 235, 150, 220), width=7)
    d1.line(pts, fill=(255, 255, 245, 255), width=3)
    img1 = img1.filter(ImageFilter.GaussianBlur(1.2))
    img1.save(out / "t1.png")

    # t2.png: radiant golden-white flash burst
    img2 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(img2)
    for r in range(110, 6, -6):
        t = 1 - r / 110.0
        d2.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 230, 140, int(110 * t * t)))
    img2 = img2.filter(ImageFilter.GaussianBlur(4.0))
    img2.save(out / "t2.png")

    layers = [
        # Rotating golden storm array on ground
        {
            "tex": ["t0.png"],
            "keys": (
                make_span(0, 15, 200, 140, 380, 265, 0, 45, (255, 220, 120, 40), (255, 235, 160, 220))
                + make_span(15, 75, 380, 265, 400, 280, 45, 225, (255, 235, 160, 220), (255, 210, 110, 200))
                + make_span(75, 90, 400, 280, 430, 300, 225, 270, (255, 210, 110, 200), (255, 210, 110, 0))
            ),
        },
        # Central golden shockwave flash
        {
            "tex": ["t2.png"],
            "keys": (
                make_span(0, 20, 120, 90, 360, 260, 0, 0, (255, 245, 200, 220), (255, 210, 110, 90))
                + make_span(30, 50, 140, 100, 380, 270, 0, 0, (255, 245, 200, 230), (255, 210, 110, 80))
                + make_span(60, 85, 160, 115, 400, 285, 0, 0, (255, 245, 200, 210), (255, 210, 110, 0))
            ),
        },
    ]
    # 4 staggered lightning bolts around the vermilion array
    bolt_specs = [
        (4, (265, 155), -6),
        (22, (375, 160), 7),
        (42, (310, 145), 2),
        (62, (350, 175), -5),
    ]
    for start_f, pos, ang in bolt_specs:
        layers.append({
            "tex": ["t1.png"],
            "keys": (
                make_span(start_f, start_f + 4, 85, 240, 125, 270, ang, ang, (255, 250, 210, 255), (255, 235, 160, 240), pos0=pos, pos1=pos)
                + make_span(start_f + 4, start_f + 16, 125, 270, 60, 260, ang, ang, (255, 235, 160, 240), (255, 190, 80, 0), pos0=pos, pos1=pos)
            ),
        })
    (out / "str.json").write_text(json.dumps({"fps": 60, "maxKey": 90, "layers": layers}), "utf8")


# ---------------------------------------------------------------------------
# 3. Priest: str_magnus (Magnus Exorcismus, roBrowser ID 113)
# ---------------------------------------------------------------------------
def gen_str_magnus():
    out = STR_DIR / "str_magnus"
    ensure_dir(out)

    size = 256
    cx = cy = size / 2.0

    # t0.png: giant blue-gold exorcism magic circle + outer runes
    img0 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d0 = ImageDraw.Draw(img0)
    d0.ellipse([10, 10, size - 10, size - 10], outline=(110, 185, 255, 220), width=6)
    d0.ellipse([22, 22, size - 22, size - 22], outline=(255, 225, 130, 210), width=4)
    d0.ellipse([44, 44, size - 44, size - 44], outline=(140, 205, 255, 180), width=3)
    # 12 rune ticks between outer and inner ring
    for i in range(12):
        ang = i * (2 * math.pi / 12)
        x1, y1 = cx + math.cos(ang) * 86, cy + math.sin(ang) * 86
        x2, y2 = cx + math.cos(ang) * 112, cy + math.sin(ang) * 112
        d0.line([(x1, y1), (x2, y2)], fill=(255, 235, 160, 210), width=4)
    # Inscribed octagon
    oct_pts = [(cx + math.cos(i * math.pi / 4) * 84, cy + math.sin(i * math.pi / 4) * 84) for i in range(9)]
    d0.line(oct_pts, fill=(130, 200, 255, 170), width=3)
    img0 = img0.filter(ImageFilter.GaussianBlur(1.2))
    img0.save(out / "t0.png")

    # t1.png: glowing sacred golden-white cross
    img1 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    # Outer blue halo around cross
    d1.rectangle([cx - 22, 22, cx + 22, size - 22], fill=(120, 195, 255, 130))
    d1.rectangle([22, cy - 22, size - 22, cy + 22], fill=(120, 195, 255, 130))
    # Bright golden-white cross core
    d1.rectangle([cx - 12, 28, cx + 12, size - 28], fill=(255, 242, 180, 235))
    d1.rectangle([28, cy - 12, size - 28, cy + 12], fill=(255, 242, 180, 235))
    d1.rectangle([cx - 5, 36, cx + 5, size - 36], fill=(255, 255, 250, 255))
    d1.rectangle([36, cy - 5, size - 36, cy + 5], fill=(255, 255, 250, 255))
    img1 = img1.filter(ImageFilter.GaussianBlur(2.0))
    img1.save(out / "t1.png")

    layers = [
        {
            "tex": ["t0.png"],
            "keys": (
                make_span(0, 18, 160, 115, 310, 220, 0, 30, (180, 225, 255, 40), (220, 240, 255, 230))
                + make_span(18, 102, 310, 220, 320, 228, 30, 150, (220, 240, 255, 230), (220, 240, 255, 210))
                + make_span(102, 120, 320, 228, 335, 240, 150, 180, (220, 240, 255, 210), (180, 225, 255, 0))
            ),
        },
        {
            "tex": ["t1.png"],
            "keys": (
                make_span(0, 20, 140, 100, 275, 195, 0, 0, (255, 245, 200, 50), (255, 248, 220, 240))
                + make_span(20, 60, 275, 195, 290, 206, 0, 0, (255, 248, 220, 240), (255, 240, 190, 190))
                + make_span(60, 102, 290, 206, 275, 195, 0, 0, (255, 240, 190, 190), (255, 248, 220, 230))
                + make_span(102, 120, 275, 195, 295, 210, 0, 0, (255, 248, 220, 230), (255, 245, 200, 0))
            ),
        },
    ]
    (out / "str.json").write_text(json.dumps({"fps": 60, "maxKey": 120, "layers": layers}), "utf8")


# ---------------------------------------------------------------------------
# 4. Assassin: str_sonicblow (roBrowser ID 143)
# ---------------------------------------------------------------------------
def gen_str_sonicblow():
    out = STR_DIR / "str_sonicblow"
    ensure_dir(out)

    # t0.png: razor-sharp crimson-white crescent slash
    w, h = 256, 128
    img0 = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d0 = ImageDraw.Draw(img0)
    # Crimson outer slash
    d0.polygon([(12, 64), (128, 30), (244, 64), (128, 56)], fill=(255, 70, 95, 220))
    # Bright white-silver core blade
    d0.polygon([(28, 64), (128, 40), (228, 64), (128, 54)], fill=(255, 240, 245, 255))
    img0 = img0.filter(ImageFilter.GaussianBlur(1.4))
    img0.save(out / "t0.png")

    # 8 rapid alternating-angle afterimage slashes over 28 frames (~0.46s)
    angles = [-35, 35, -15, 20, -50, 48, 0, -28]
    offsets = [(-14, -10), (14, -8), (-10, 8), (12, 10), (-16, 0), (16, -4), (0, 12), (4, -14)]
    layers = []
    for idx, (ang, (ox, oy)) in enumerate(zip(angles, offsets)):
        f0 = idx * 3
        p0 = (320 + ox, 240 + oy)
        p1 = (320 - ox, 240 - oy)
        layers.append({
            "tex": ["t0.png"],
            "keys": (
                make_span(f0, f0 + 3, 120, 48, 220, 74, ang, ang + 6, (255, 190, 205, 255), (255, 120, 145, 220), pos0=p0, pos1=p1)
                + make_span(f0 + 3, f0 + 7, 220, 74, 250, 44, ang + 6, ang + 10, (255, 120, 145, 220), (255, 60, 90, 0), pos0=p1, pos1=p1)
            ),
        })
    (out / "str.json").write_text(json.dumps({"fps": 60, "maxKey": 30, "layers": layers}), "utf8")


# ---------------------------------------------------------------------------
# 5. Monk: tex_asura1.png & tex_asura2.png (roBrowser ID 328)
# ---------------------------------------------------------------------------
def gen_asura_textures():
    ensure_dir(FXTEX_DIR)

    # tex_asura1.png: vertical crimson-gold-white ki pillar texture (for CYLINDER)
    w, h = 128, 256
    img1 = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(img1)
    rng = random.Random(328)
    for x in range(0, w, 4):
        dist = abs(x - w / 2.0) / (w / 2.0)
        base_a = int(200 * (1 - 0.5 * dist))
        d1.line([(x, 0), (x, h)], fill=(255, 150, 55, base_a), width=4)
    # Rising white-gold energy streaks
    for _ in range(24):
        x = rng.randint(8, w - 8)
        y0 = rng.randint(0, h // 2)
        y1 = rng.randint(h // 2, h)
        d1.line([(x, y0), (x, y1)], fill=(255, 245, 210, rng.randint(140, 255)), width=rng.randint(2, 5))
    img1 = img1.filter(ImageFilter.GaussianBlur(1.5))
    img1.save(FXTEX_DIR / "tex_asura1.png")

    # tex_asura2.png: explosive radial ki burst / shockwave flare
    s = 256
    img2 = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(img2)
    cx = cy = s / 2.0
    for r in range(118, 6, -5):
        t = 1 - r / 118.0
        col = (255, int(110 + 145 * t), int(35 + 210 * t * t), int(180 * t * t))
        d2.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
    for i in range(16):
        ang = i * (2 * math.pi / 16)
        x2 = cx + math.cos(ang) * 120
        y2 = cy + math.sin(ang) * 120
        d2.line([(cx, cy), (x2, y2)], fill=(255, 230, 150, 175), width=5)
    img2 = img2.filter(ImageFilter.GaussianBlur(2.2))
    img2.save(FXTEX_DIR / "tex_asura2.png")


# ---------------------------------------------------------------------------
# 6. Hunter: tex_falcon.png (diving falcon sprite for Blitz Beat)
# ---------------------------------------------------------------------------
def gen_falcon_texture():
    ensure_dir(FXTEX_DIR)
    s = 128
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Diving falcon facing down-right with swept wings
    # Left/upper swept wing
    d.polygon([(64, 58), (14, 16), (26, 48), (48, 66)], fill=(120, 82, 46, 255), outline=(65, 42, 22, 255))
    d.polygon([(58, 56), (22, 24), (34, 46), (52, 60)], fill=(168, 122, 74, 255))
    # Right/lower swept wing
    d.polygon([(68, 56), (112, 18), (96, 52), (76, 68)], fill=(110, 74, 42, 255), outline=(65, 42, 22, 255))
    d.polygon([(70, 56), (104, 26), (90, 48), (74, 62)], fill=(162, 118, 70, 255))
    # Tail feathers
    d.polygon([(54, 46), (64, 16), (74, 46)], fill=(95, 65, 38, 255))
    # Body (warm brown + cream breast)
    d.ellipse([48, 44, 80, 92], fill=(138, 96, 56, 255), outline=(65, 42, 22, 255))
    d.ellipse([54, 54, 74, 88], fill=(235, 220, 190, 255))
    # Head & golden beak pointing down
    d.ellipse([54, 76, 74, 98], fill=(110, 74, 42, 255))
    d.polygon([(59, 94), (69, 94), (64, 112)], fill=(255, 200, 45, 255))
    # Fierce yellow eyes
    d.ellipse([57, 83, 62, 88], fill=(255, 230, 70, 255))
    d.ellipse([66, 83, 71, 88], fill=(255, 230, 70, 255))
    # Golden wind-aura edge glow
    img.save(FXTEX_DIR / "tex_falcon.png")


# ---------------------------------------------------------------------------
# 7. Synthesized WAV sound effects
# ---------------------------------------------------------------------------
def write_wav(path: Path, samples, rate=22050):
    ensure_dir(path.parent)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(rate)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s))
            frames += struct.pack("<h", int(v * 32767))
        wf.writeframes(bytes(frames))


def gen_sounds():
    rate = 22050
    rng = random.Random(2026)

    # 1) wizard_stormgust.wav: roaring blizzard wind + crystalline ice chimes (2.0s)
    n = int(rate * 2.0)
    lp = 0.0
    samples = []
    for i in range(n):
        t = i / rate
        env = min(1.0, t / 0.18) * max(0.0, 1.0 - max(0.0, t - 1.35) / 0.65)
        noise = rng.uniform(-1.0, 1.0)
        # Sweeping low-pass wind roar
        alpha = 0.04 + 0.06 * (0.5 + 0.5 * math.sin(2 * math.pi * 1.2 * t))
        lp += alpha * (noise - lp)
        # Ice crystal shimmer chimes
        chime = 0.14 * math.sin(2 * math.pi * (1760 + 220 * math.sin(t * 9)) * t) * (0.5 + 0.5 * math.sin(t * 14))
        chime += 0.09 * math.sin(2 * math.pi * 2637 * t) * (0.5 + 0.5 * math.cos(t * 19))
        samples.append(env * (lp * 1.8 + chime) * 0.65)
    write_wav(SOUNDS_DIR / "wizard_stormgust.wav", samples, rate)

    # 2) wizard_fire_ivy.wav: booming vermilion thunderclap + crackling lightning (1.6s)
    n = int(rate * 1.6)
    lp = 0.0
    samples = []
    for i in range(n):
        t = i / rate
        # Initial crack + rolling thunder
        crack = math.exp(-t * 14.0) * rng.uniform(-1.0, 1.0)
        rumble_env = min(1.0, t / 0.04) * math.exp(-t * 2.2)
        noise = rng.uniform(-1.0, 1.0)
        lp += 0.035 * (noise - lp)
        sub = 0.35 * math.sin(2 * math.pi * (68 - 22 * min(1.0, t)) * t)
        crackle = 0.25 * rng.uniform(-1.0, 1.0) if (rng.random() < 0.04 * rumble_env) else 0.0
        samples.append((crack * 0.8 + rumble_env * (lp * 2.4 + sub) + crackle) * 0.72)
    write_wav(SOUNDS_DIR / "wizard_fire_ivy.wav", samples, rate)

    # 3) cru_grand_cross.wav: resonant holy bell chord + radiant pillar surge (1.4s)
    n = int(rate * 1.4)
    samples = []
    freqs = [523.25, 659.25, 783.99, 1046.5, 1567.98]
    for i in range(n):
        t = i / rate
        env = min(1.0, t / 0.03) * math.exp(-t * 2.4)
        chord = sum(math.sin(2 * math.pi * f * t) / (idx + 1) for idx, f in enumerate(freqs))
        surge = 0.25 * math.sin(2 * math.pi * (261.63 + 120 * t) * t) * min(1.0, t / 0.1) * math.exp(-t * 1.8)
        samples.append(env * chord * 0.45 + surge * 0.4)
    write_wav(SOUNDS_DIR / "cru_grand_cross.wav", samples, rate)

    # 4) hunter_blitzbeat.wav: sharp falcon screech + wing swoop (0.55s)
    n = int(rate * 0.55)
    lp = 0.0
    samples = []
    for i in range(n):
        t = i / rate
        # Piercing descending raptor cry
        cry_env = min(1.0, t / 0.02) * math.exp(-t * 6.5)
        f = 2400 - 1100 * min(1.0, t / 0.35) + 120 * math.sin(2 * math.pi * 45 * t)
        cry = (0.6 * math.sin(2 * math.pi * f * t) + 0.3 * math.sin(2 * math.pi * 2 * f * t)) * cry_env
        # Wing swoop whoosh
        swoop_env = math.sin(math.pi * min(1.0, t / 0.45)) * 0.4
        noise = rng.uniform(-1.0, 1.0)
        lp += 0.12 * (noise - lp)
        samples.append((cry * 0.55 + lp * swoop_env * 1.4) * 0.75)
    write_wav(SOUNDS_DIR / "hunter_blitzbeat.wav", samples, rate)


if __name__ == "__main__":
    gen_str_stormgust()
    gen_str_lord()
    gen_str_magnus()
    gen_str_sonicblow()
    gen_asura_textures()
    gen_falcon_texture()
    gen_sounds()
    print("Generated all v2.3 P0 assets successfully.")

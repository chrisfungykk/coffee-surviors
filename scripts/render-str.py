#!/usr/bin/env python3
"""Render a coffee-surviors STR (str.json + t*.png) into composited PNG frames.

This mirrors the game engine's STR player (client/build/soul_linker-*.js,
pose()): each layer is a textured rectangle, NOT a perspective-warped quad.
  - t==0 keys are keyframe starts; a t==1 key at the same frame is the
    per-frame delta for interpolation (value = n + r*(frame - n.f)).
  - The rectangle uses xy[0]/xy[1] (left/right) and xy[4]/xy[7] (top/bottom).
  - Texture index comes from af/ani/d (animation), not from t.
  - Rotation comes from angle 'a' (degrees). Alpha from c[3], tint from c[0..2].

Usage:
  python3 scripts/render-str.py <str_dir> <out_png> [frame1 frame2 ...]
If no frames are given, renders the mid-frame (maxKey//2).
Background is a mid green (game ground) so translucent effects read correctly.
"""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops


def find_keys(layer, frame):
    """Return (n, r): most recent t==0 key with f<=frame, and its t==1
    partner at the same frame (or None)."""
    n = None
    r = None
    for k in layer["keys"]:
        if k["f"] > frame:
            break
        if k["t"] == 0:
            n = k
            r = None
        elif n is not None and k["f"] == n["f"]:
            r = k
    return n, r


def interp(n, r, frame, idx):
    """Interpolated value of field idx from key n (+r delta)."""
    if r is None:
        return n[idx] if isinstance(n[idx], (int, float)) else n[idx]
    i = frame - n["f"]
    v0, v1 = n[idx], r[idx]
    if isinstance(v0, list):
        return [a + b * i for a, b in zip(v0, v1)]
    return v0 + v1 * i


def tex_index(n, r, frame, ntex):
    """Texture index from af/ani/d, mirroring the engine."""
    if ntex <= 1:
        return 0
    g = n.get("af", 0) or 0
    b = (r or {}).get("ani", 0) or 0
    x = (r or {}).get("d", 0) or 0
    i = frame - n["f"] if r is not None else 0
    if r is not None and b == 1:
        g = (n.get("af", 0) or 0) + (r.get("af", 0) or 0) * i
    elif b == 2:
        g = min((n.get("af", 0) or 0) + x * i, ntex - 1)
    elif b == 3:
        g = ((n.get("af", 0) or 0) + x * i) % ntex
    elif b == 4:
        g = (((n.get("af", 0) or 0) - x * i) % ntex + ntex) % ntex
    return max(0, min(ntex - 1, int(math.floor(g))))


def render_frame(str_dir: Path, frame: int, size: int = 640, *,
                 background=(96, 128, 96, 255), center=None, scale=None):
    data = json.loads((str_dir / "str.json").read_text())
    layers = data["layers"]
    xs, ys = [], []
    for layer in layers:
        for k in layer["keys"]:
            if k["t"] == 0:
                xs.append(k["pos"][0])
                ys.append(k["pos"][1])
    if not xs:
        return Image.new("RGBA", (size, size), background)
    cx = (min(xs) + max(xs)) / 2
    cy = (min(ys) + max(ys)) / 2
    span = max(max(xs) - min(xs), max(ys) - min(ys), 200)
    if center is not None:
        cx, cy = center
    if scale is None:
        scale = (size * 0.85) / span
    ox = size / 2 - cx * scale
    oy = size / 2 - cy * scale

    canvas = Image.new("RGBA", (size, size), background)
    for layer in layers:
        n, r = find_keys(layer, frame)
        if n is None:
            continue
        # Visibility: a key without an interpolation partner only shows on
        # its exact frame.
        if r is None and frame - n["f"] >= 1:
            continue
        pos = interp(n, r, frame, "pos")
        xy = interp(n, r, frame, "xy")
        c = interp(n, r, frame, "c")
        ang = interp(n, r, frame, "a")
        alpha = max(0.0, min(1.0, c[3] / 255.0))
        if alpha <= 0.01:
            continue
        ti = tex_index(n, r, frame, len(layer["tex"]))
        if ti >= len(layer["tex"]):
            continue
        tex_path = str_dir / layer["tex"][ti]
        if not tex_path.exists():
            continue
        tex = Image.open(tex_path).convert("RGBA")
        # Tint by color (multiply RGB) and apply alpha.
        rr, gg, bb = int(c[0]), int(c[1]), int(c[2])
        if (rr, gg, bb) != (255, 255, 255):
            tint = Image.new("RGBA", tex.size, (rr, gg, bb, 255))
            tex = ImageChops.multiply(tex, tint)
        if alpha < 1.0:
            tex.putalpha(tex.split()[3].point(lambda v: int(v * alpha)))
        # Rectangle: left=xy[0], right=xy[1], top=xy[4], bottom=xy[7].
        left, right = xy[0], xy[1]
        top, bottom = xy[4], xy[7]
        w = max(1, int(round((right - left) * scale)))
        h = max(1, int(round((bottom - top) * scale)))
        if w <= 1 or h <= 1:
            continue
        spr = tex.resize((w, h), Image.BICUBIC)
        if ang:
            spr = spr.rotate(-ang, resample=Image.BICUBIC, expand=True)
        # Center: pos + ((left+right)/2, (top+bottom)/2), in canvas coords.
        dx, dy = (left + right) / 2, (top + bottom) / 2
        if n.get('rotateOrigin') and ang:
            co, si = math.cos(math.radians(ang)), math.sin(math.radians(ang))
            dx, dy = dx * co - dy * si, dx * si + dy * co
        ccx = ox + (pos[0] + dx) * scale
        ccy = oy + (pos[1] + dy) * scale
        x0 = int(round(ccx - spr.width / 2))
        y0 = int(round(ccy - spr.height / 2))
        if n.get("add"):
            tmp = Image.new("RGBA", (size, size), (0, 0, 0, 0))
            tmp.paste(spr, (x0, y0), spr)
            canvas = ImageChops.screen(canvas, tmp)
        else:
            canvas.paste(spr, (x0, y0), spr)
    return canvas


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    str_dir = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    data = json.loads((str_dir / "str.json").read_text())
    frames = [int(x) for x in sys.argv[3:]] or [data["maxKey"] // 2]
    imgs = [render_frame(str_dir, f) for f in frames]
    w, h = imgs[0].size
    sheet = Image.new("RGBA", (w * len(imgs), h + 28), (10, 10, 16, 255))
    from PIL import ImageDraw
    draw = ImageDraw.Draw(sheet)
    for i, (img, f) in enumerate(zip(imgs, frames)):
        sheet.paste(img, (i * w, 28))
        draw.text((i * w + 8, 8), f"frame {f}", fill=(255, 255, 255, 255))
    sheet.convert("RGB").save(out_path)
    print(f"wrote {out_path} ({len(frames)} frame(s))")


if __name__ == "__main__":
    main()

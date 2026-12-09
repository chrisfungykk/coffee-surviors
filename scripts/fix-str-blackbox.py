#!/usr/bin/env python3
"""Fix opaque near-black backgrounds in STR textures (black-box artifacts).

Some original RO effect textures (e.g. lord_blast_d.bmp) have a very dark
grey background (27,27,27) instead of pure black (0,0,0), so the converter's
strict pure-black keying left them fully opaque. Rendered at large scale they
draw a big black square. This applies luminance-to-alpha unpremultiplication
with a near-black threshold so the background becomes transparent and only
the glowing part stays.

Usage:
  python3 scripts/fix-str-blackbox.py <str_dir> [more str_dirs...]
  python3 scripts/fix-str-blackbox.py client/assets/str/str_firepillar
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

# Pixels at or below this luminance are treated as background -> transparent.
THRESHOLD = 40


def fix_png(path: Path) -> bool:
    im = Image.open(path).convert("RGBA")
    arr = np.array(im).astype(np.float32)
    rgb = arr[:, :, :3]
    alpha = arr[:, :, 3]
    # Only fix fully-opaque images (the black-box risk); leave already
    # transparent textures alone.
    if not (alpha == 255).all():
        return False
    lum = rgb.max(axis=2)  # brightest channel drives the glow alpha
    # Background: near-black -> fully transparent
    bg = lum <= THRESHOLD
    # Foreground: alpha = luminance, RGB unpremultiplied (preserves the
    # composited colour while making dark areas transparent).
    new_alpha = np.where(bg, 0, lum)
    # Avoid division by zero; where lum>0 unpremultiply, else 0.
    safe = np.where(lum > 0, lum, 1)
    new_rgb = np.where(
        bg[:, :, None],
        0,
        np.clip(rgb / (safe[:, :, None] / 255.0), 0, 255),
    )
    out = np.dstack([new_rgb, new_alpha]).astype(np.uint8)
    Image.fromarray(out, "RGBA").save(path)
    return True


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    fixed = []
    for target in sys.argv[1:]:
        p = Path(target)
        if p.is_file() and p.suffix == ".png":
            if fix_png(p):
                fixed.append(str(p))
        elif p.is_dir():
            for png in sorted(p.glob("t*.png")):
                if fix_png(png):
                    fixed.append(str(png))
    print(f"fixed {len(fixed)} texture(s):")
    for f in fixed:
        print(" ", f)


if __name__ == "__main__":
    main()

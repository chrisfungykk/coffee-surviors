#!/usr/bin/env python3
"""Convert official Ragnarok Online binary .str + .bmp/.tga assets into
coffee-surviors JSON STR (str.json + t0.png..tN.png) and PNG fxtex format.

Usage:
  python3 scripts/convert-grf-str.py str <input.str> <output_dir>
  python3 scripts/convert-grf-str.py tex <input.tga|bmp> <output.png>
"""
from pathlib import Path
import json
import struct
import sys
from PIL import Image


def convert_image_to_rgba_png(src: Path, dst: Path) -> None:
    """Convert an RO .bmp or .tga texture to RGBA PNG, keying out RO magenta
    (255, 0, 255) and black backgrounds when no alpha channel exists.

    Original RO glow textures often have a near-black background (e.g. dark
    grey 27,27,27 from the .bmp) rather than pure black (0,0,0). A strict
    pure-black key leaves those fully opaque, and they render as a black
    square at large scale. For a dark corner we therefore use
    luminance-to-alpha unpremultiplication (threshold 40): the dark
    background becomes transparent and only the glowing part stays.
    """
    import numpy as np

    img = Image.open(src)
    had_alpha = img.mode in ("RGBA", "LA") or (
        img.mode == "P" and "transparency" in img.info
    )
    rgba = img.convert("RGBA")
    if not had_alpha:
        px = rgba.load()
        w, h = rgba.size
        corner = px[0, 0]
        is_magenta_bg = corner[0] >= 250 and corner[1] <= 5 and corner[2] >= 250
        corner_lum = max(corner[0], corner[1], corner[2])
        if is_magenta_bg:
            for y in range(h):
                for x in range(w):
                    r, g, b, a = px[x, y]
                    if r >= 250 and g <= 5 and b >= 250:
                        px[x, y] = (0, 0, 0, 0)
        elif corner_lum < 40:
            # Near-black background: luminance-to-alpha unpremultiplication.
            arr = np.array(rgba).astype(np.float32)
            rgb = arr[:, :, :3]
            lum = rgb.max(axis=2)
            bg = lum <= 40
            new_alpha = np.where(bg, 0, lum)
            safe = np.where(lum > 0, lum, 1)
            new_rgb = np.where(
                bg[:, :, None],
                0,
                np.clip(rgb / (safe[:, :, None] / 255.0), 0, 255),
            )
            rgba = Image.fromarray(
                np.dstack([new_rgb, new_alpha]).astype(np.uint8), "RGBA"
            )
    dst.parent.mkdir(parents=True, exist_ok=True)
    rgba.save(dst, format="PNG")


def parse_binary_str(str_path: Path) -> dict:
    """Parse an RO binary .str file (version 0x94 / 148)."""
    data = str_path.read_bytes()
    if len(data) < 36 or data[:4] != b"STRM":
        raise ValueError(f"Invalid STR magic in {str_path}: {data[:4]!r}")

    version, fps, max_key, layer_num = struct.unpack_from("<IIII", data, 4)
    if version != 0x94:
        raise ValueError(f"Unsupported STR version 0x{version:x} in {str_path}")

    off = 36  # 4 magic + 16 header ints + 16 reserved bytes
    layers = []
    for _ in range(layer_num):
        (tex_cnt,) = struct.unpack_from("<I", data, off)
        off += 4
        tex_names = []
        for _ in range(tex_cnt):
            raw = data[off : off + 128]
            off += 128
            name = raw.split(b"\x00", 1)[0].decode("cp949", errors="replace").strip()
            tex_names.append(name)

        (key_cnt,) = struct.unpack_from("<I", data, off)
        off += 4
        keys = []
        for _ in range(key_cnt):
            vals = struct.unpack_from("<ii2f8f8ffiff4fiii", data, off)
            off += 124
            frame = vals[0]
            ktype = vals[1]
            pos = [vals[2], vals[3]]
            uv = list(vals[4:12])
            xy = list(vals[12:20])
            aniframe = vals[20]
            anitype = vals[21]
            delay = vals[22]
            angle = vals[23]
            color = list(vals[24:28])
            _srcalpha = vals[28]
            dstalpha = vals[29]
            # D3DBLEND_ONE (2) = additive blending
            add = dstalpha == 2
            keys.append(
                {
                    "f": frame,
                    "t": ktype,
                    "pos": pos,
                    "xy": xy,
                    "uv": uv,
                    "a": angle,
                    "c": color,
                    "ani": anitype,
                    "af": aniframe,
                    "d": delay,
                    "add": add,
                }
            )
        layers.append({"tex": tex_names, "keys": keys})

    return {"fps": fps, "maxKey": max_key, "layers": layers}


def convert_str(str_path: Path, out_dir: Path) -> None:
    parsed = parse_binary_str(str_path)
    src_dir = str_path.parent
    src_lookup = {p.name.lower(): p for p in src_dir.iterdir() if p.is_file()}

    # Clean existing t*.png in out_dir so no stale recreated textures remain
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("t*.png"):
        old.unlink()

    tex_map: dict[str, str] = {}
    out_layers = []
    for layer in parsed["layers"]:
        mapped_tex = []
        for raw_name in layer["tex"]:
            base = Path(raw_name.replace("\\", "/")).name.lower()
            if base not in tex_map:
                if base not in src_lookup:
                    raise FileNotFoundError(
                        f"Texture {raw_name!r} referenced by {str_path.name} not found in {src_dir}"
                    )
                out_name = f"t{len(tex_map)}.png"
                convert_image_to_rgba_png(src_lookup[base], out_dir / out_name)
                tex_map[base] = out_name
            mapped_tex.append(tex_map[base])
        out_layers.append({"tex": mapped_tex, "keys": layer["keys"]})

    out_json = {
        "fps": parsed["fps"],
        "maxKey": parsed["maxKey"],
        "layers": out_layers,
    }
    (out_dir / "str.json").write_text(
        json.dumps(out_json, separators=(",", ":")), encoding="utf-8"
    )
    print(
        f"Converted {str_path.name} -> {out_dir}: "
        f"{len(out_layers)} layers, {len(tex_map)} textures, maxKey={parsed['maxKey']}, fps={parsed['fps']}"
    )


def main():
    if len(sys.argv) != 4 or sys.argv[1] not in ("str", "tex"):
        print(__doc__)
        sys.exit(2)
    mode, inp, out = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    if mode == "str":
        convert_str(inp, out)
    else:
        convert_image_to_rgba_png(inp, out)


if __name__ == "__main__":
    main()

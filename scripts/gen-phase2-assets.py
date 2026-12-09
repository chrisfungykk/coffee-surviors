#!/usr/bin/env python3
"""Phase 2 transcendent-skill assets: copy staged GRF originals into the game.

Copies, from ~/workspace/ro-original-assets/ (extracted 2026-12-09 from the
official data.grf, kept permanently per the user's decision):
  1. 9 staged .str conversions -> client/assets/str/str_<name>/ (+ manifest.str)
  2. 19 trans-skill .wav files (Korean names mapped to ASCII) -> sounds/ (+ manifest.sounds)
  3. 17 loose effect textures (tarot01-14, purpleslash, shield_boomerang,
     ring_jadu) converted to PNG -> fxtex/ (+ manifest.fxTextures)
     (ring_yellow / alpha_down / alpha_center already ship; skipped.)

Idempotent: re-running only overwrites identical content and leaves the
manifest unchanged when entries already exist.
"""
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "client" / "assets"
ORIG = Path("/home/hatch/workspace/ro-original-assets")
import importlib.util

_spec = importlib.util.spec_from_file_location(
    "convert_grf_str", ROOT / "scripts" / "convert-grf-str.py"
)
_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)
convert_image_to_rgba_png = _mod.convert_image_to_rgba_png

STR_MAP = {
    "asum": "str_asum",          # Assumptio (HP_ASSUMPTIO)
    "cart": "str_cart",          # Cart Termination (WS_CARTTERMINATION)
    "melt": "str_melt",          # Shattering Strike / Meltdown (WS_MELTDOWN)
    "meteor2": "str_meteor2",    # Napalm Vulcan variants (HW_NAPALMVULCAN)
    "meteor3": "str_meteor3",
    "meteor4": "str_meteor4",
    "sword": "str_sword",        # Upgrade Weapon (WS_WEAPONREFINE)
    "사람효과": "str_soulchange",  # Soul Exhale / Soul Change (PF_SOULCHANGE)
    "소울번": "str_soulburn",     # Soul Siphon / Soul Burn (PF_SOULBURN)
}

# Korean-named trans wavs -> ASCII sound keys (same sounds, RO originals).
WAV_MAP = {
    "가스펠": "cru_gospel",
    "기공포": "mon_palmstrike",
    "달빛세레나데": "bard_moonlit",
    "마법력 증폭": "wizard_magicpower",
    "매직 크래쉬": "wizard_magiccrasher",
    "맹호경파산": "mon_tigerfist",
    "메테오 어썰트": "assassin_meteorassault",
    "버서크": "knight_berserk",
    "비트 조인트": "knight_jointbeat",
    "샤프슈팅": "hunter_sharpshooting",
    "소울 체인지": "sage_soulchange",
    "아숨프티오": "priest_assumptio",
    "오라 블레이드": "knight_aurablade",
    "윈드워크": "hunter_windwalk",
    "프레셔": "cru_pressure",
    "헤드 크러쉬": "knight_headcrush",
    "헤르모드의 지팡이": "bard_hermode",
    # English-named trans wavs (kept as-is):
    "black_maximize_power_sword_bic": "black_maximize_power_sword_bic",
    "black_overthrust": "black_overthrust",
    # Base-skill originals reused by trans skills (Acid Demonstration, Stealth):
    "assasin_venomdust": "assasin_venomdust",
    "assasin_cloaking": "assasin_cloaking",
}

# Loose effect textures -> fxtex PNGs (tarot cards for Tarot Card of Fate).
TEX_SRC = ORIG / "data" / "texture" / "effect"
TEX_MAP = {f"tarot{i:02d}": f"tex_tarot{i:02d}" for i in range(1, 15)}
TEX_MAP.update({
    "purpleslash": "tex_purpleslash",
    "shield_boomerang": "tex_shield_boomerang",
    "ring_jadu": "tex_ring_jadu",
})


def main():
    manifest_path = ASSETS / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    changed = []

    for staged, name in STR_MAP.items():
        src = ORIG / "staged" / staged
        assert (src / "str.json").is_file(), f"missing staged {staged}"
        dst = ASSETS / "str" / name
        dst.mkdir(parents=True, exist_ok=True)
        for f in src.iterdir():
            if f.is_file():
                shutil.copyfile(f, dst / f.name)
        manifest["str"][name] = f"str/{name}/str.json"
        changed.append(f"str {name} ({len(list(src.iterdir()))} files)")

    wav_dir = ORIG / "data" / "wav" / "effect"
    for stem, key in WAV_MAP.items():
        src = wav_dir / f"{stem}.wav"
        assert src.is_file(), f"missing wav {stem}"
        dst = ASSETS / "sounds" / f"{key}.wav"
        shutil.copyfile(src, dst)
        manifest["sounds"][key] = f"sounds/{key}.wav"
        changed.append(f"sound {key}")

    for stem, key in TEX_MAP.items():
        src = None
        for ext in (".tga", ".bmp"):
            cand = TEX_SRC / f"{stem}{ext}"
            if cand.is_file():
                src = cand
                break
        assert src is not None, f"missing texture {stem}"
        dst = ASSETS / "fxtex" / f"{key}.png"
        convert_image_to_rgba_png(src, dst)
        manifest["fxTextures"][key] = f"fxtex/{key}.png"
        changed.append(f"fxtex {key}")

    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"Phase 2 assets: {len(changed)} items")
    for c in changed:
        print("  ", c)


if __name__ == "__main__":
    main()

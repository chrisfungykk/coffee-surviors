"""Phase 2 T4 content: Lord of Death card + pets, Horong pet, emerald stages.

Idempotent: re-running leaves every file unchanged when the content is
already present. Run with the test venv (Pillow needed for the card art):
  ~/workspace/coffee-test/venv/bin/python scripts/gen-phase2-content.py

- admin/item-library.json: card 300298 亡靈君主卡片 (tier 4, custom id
  following 300297 哥布靈王卡片), pets lord_of_death (egg 99011, MVP pet
  following baphomet 99010 / osiris 99009) and horong (egg 9047).
- client/rules.json: cardDrops lord_of_death -> 300298, cardIds += 300298,
  petDrops lord_of_death + horong.
- client/assets/manifest.json: cards += 300298 (name/image/description).
- admin/rewards.json: boss.emerald stages += niflheim (emerald eligibility
  extended to Tier 4; scripts/party_loot.py jewel_limits gates on this
  list), info text updated from 第 3 階 to 第 3、4 階.
- client/assets/cards/300298.png: PLACEHOLDER card art composed from the
  largest frame of the lord_of_death sprite (which is itself a Baphomet
  placeholder pending a real Lord of Death extraction from data.grf).
  Do not present it as final art.
- Valkyrie set fix (pre-existing v2.0 crash, found while debugging the
  test-gear-affixes flake): Baphomet's drop table lists 2421 Valkyrian
  Shoes and 2524 Valkyrian Manteau, but neither was registered in the
  engine gear table (Lo), so any settlement that rolled either id threw
  'bad' inside coffeeCompleteGear (~58% of Baphomet kills in the test
  harness). reference/shared.js now registers both via dc(), exactly
  like 2357 Valkyrie Armor (same transcendent set, same def values from
  rAthena: shoes DEF 4, manteau DEF 3). dc() also adds them to the dm
  set, so Du() filters them from random loot pools exactly like 2357
  (listed in the drop table, granted through the story-item path, not
  random rolls). This generator adds their item-library gear entries,
  manifest items entries, and placeholder icons (2421 copies Sleipnir
  2410 art, 2524 copies Muffler 2503 art — both placeholders pending
  real GRF item-icon extraction).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

CARD_ID = '300298'
CARD = {
    'name': '亡靈君主卡片',
    'description': (
        'ATK +12%\n_______________________\n'
        'Increases Physical Damage against Undead race by 30%.\n'
        '_______________________\nType: Card\nCompound on: Armor\nWeight: 1'
    ),
    'image': 'cards/300298.png',
    'slot': 'armor',
    'tier': 4,
    'bonuses': [{'name': '+12% 傷害', 'value': 0.12}],
}
CARD_MANIFEST = {
    'name': 'Lord of Death Card',
    'image': 'cards/300298.png',
    'description': CARD['description'].split('\n'),
}

PETS_LIBRARY = {
    'lord_of_death': {
        'name': '亡靈君主',
        'egg': 99011,
        'bonuses': [
            {'name': '+8% 傷害', 'value': 0.08},
            {'name': '+5% 移動速度', 'value': 0.05},
            {'name': '+4% 爆擊', 'value': 0.04},
        ],
    },
    'horong': {
        'name': '鬼火',  # established zh-TW monster name (item-library)
        'egg': 9047,
        'bonuses': [
            {'name': '+3% 傷害', 'value': 0.03},
            {'name': '+3% 移動速度', 'value': 0.03},
        ],
    },
}

PET_DROPS = {
    'lord_of_death': {
        'id': 'lord_of_death', 'egg': 99011,
        'bonuses': [{'group': {'id': 1, 'value': 0.08}},
                    {'group': {'id': 3, 'value': 0.05}},
                    {'group': {'id': 7, 'value': 0.04}}],
        'secret': True, 'scale': 0.75, 'label': 'Lord of Death',
    },
    'horong': {
        'id': 'horong', 'egg': 9047, 'acc': 10041,
        'bonuses': [{'group': {'id': 1, 'value': 0.03}},
                    {'group': {'id': 3, 'value': 0.03}}],
    },
}

# Valkyrie set pieces missing from the engine (see module docstring).
# Descriptions follow the rAthena item_db text; names follow the existing
# 2357 catalog entry 巴基力的鎧甲. Bonuses are [] like 2357: the RO
# effects are class-conditional and have no simple engine helper.
GEAR_LIBRARY = {
    '2421': {
        'name': '巴基力之鞋',
        'description': (
            "A pair of shoes worn by the Valkyries, Odin's battle maidens.\n"
            '_______________________\n'
            'Cannot be destroyed in battle\n'
            '_______________________\n'
            'Mage, Archer and Acolyte classes:\nMaxHP +5 per Base Level\n'
            '_______________________\n'
            'Swordman, Merchant and Thief classes:\nMaxSP +2 per Job Level\n'
            '_______________________\n'
            'When equipped with Valkyrie Helm, Valkyrie Armor and '
            'Valkyrie Manteau:\nAll Basic Stats +1\n'
            '_______________________\n'
            'Type: Shoes\nDefense: 4\nWeight: 50\nArmor Level: 1\n'
            '_______________________\n'
            'Requirement:\nAll Transcendent classes except Novice'
        ),
        'image': 'items/2421.png',
        'slot': 'shoes',
        'base': {'atk': 0, 'matk': 0, 'def': 4, 'elv': 1},
        'bonuses': [],
    },
    '2524': {
        'name': '巴基力斗篷',
        'description': (
            "A manteau that is worn by the Valkyries, Odin's battle maidens.\n"
            '_______________________\n'
            'Cannot be destroyed in battle\n'
            '_______________________\n'
            'Mage, Archer and Acolyte classes:\nPerfect Dodge +5\n'
            '_______________________\n'
            'Swordman, Merchant and Thief classes:\n'
            'Reflect 5% of all Physical Melee Damage\n'
            '_______________________\n'
            'When equipped with Valkyrie Helm, Valkyrie Armor and '
            'Valkyrie Shoes:\nAll Basic Stats +1\n'
            '_______________________\n'
            'Type: Garment\nDefense: 3\nWeight: 50\nArmor Level: 1\n'
            '_______________________\n'
            'Requirement:\nAll Transcendent classes except Novice'
        ),
        'image': 'items/2524.png',
        'slot': 'garment',
        'base': {'atk': 0, 'matk': 0, 'def': 3, 'elv': 1},
        'bonuses': [],
    },
}

GEAR_MANIFEST = {
    '2421': {
        'name': 'Valkyrian Shoes',
        'slots': 1,
        'icon': 'items/2421.png',
        'description': GEAR_LIBRARY['2421']['description'].split('\n'),
        'art': 'items/2421_art.png',
    },
    '2524': {
        'name': 'Valkyrian Manteau',
        'slots': 1,
        'icon': 'items/2524.png',
        'description': GEAR_LIBRARY['2524']['description'].split('\n'),
        'art': 'items/2524_art.png',
    },
}

# Placeholder icons: (source png, source art) -> (dest png, dest art).
GEAR_ICON_PLACEHOLDERS = {
    '2421': ('2410', '2410'),  # Sleipnir shoes art, shoes for shoes
    '2524': ('2503', '2503'),  # Muffler art, garment for garment
}


def _load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def _dump_min(path, obj):
    # item-library.json / rewards.json are single-line, no trailing newline.
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')),
                    encoding='utf-8')


def _dump_pretty(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2),
                    encoding='utf-8')


def _card_art():
    """Compose placeholder 300x400 card art from the largest sprite frame."""
    from PIL import Image, ImageDraw

    out = ROOT / 'client/assets/cards/300298.png'
    if out.is_file():
        return 'exists'
    sprite = Image.open(ROOT / 'client/assets/sprites/lord_of_death.png').convert('RGBA')
    frames = json.loads(
        (ROOT / 'client/assets/sprites/lord_of_death.json').read_text(encoding='utf-8')
    )['frames']
    x, y, w, h = max(frames, key=lambda f: f[2] * f[3])[:4]
    frame = sprite.crop((x, y, x + w, y + h))
    canvas = Image.new('RGBA', (300, 400), (11, 17, 34, 255))
    draw = ImageDraw.Draw(canvas)
    for i in range(400):  # dark blue-black vertical gradient
        t = i / 399
        draw.line([(0, i), (300, i)],
                  fill=(int(11 + 17 * t), int(17 + 19 * t), int(34 + 34 * t), 255))
    scale = min(240 / w, 280 / h)
    art = frame.resize((max(1, int(w * scale)), max(1, int(h * scale))),
                       Image.LANCZOS)
    canvas.alpha_composite(art, ((300 - art.width) // 2, 50))
    draw.rectangle([6, 6, 293, 393], outline=(212, 166, 68, 255), width=4)
    draw.rectangle([14, 14, 285, 385], outline=(212, 166, 68, 160), width=1)
    canvas.save(out)
    return 'created'


def main():
    changed = []

    lib_path = ROOT / 'admin/item-library.json'
    lib = _load(lib_path)
    if CARD_ID not in lib['cards']:
        lib['cards'][CARD_ID] = CARD
        changed.append(f'item-library cards += {CARD_ID}')
    for gid, gear in GEAR_LIBRARY.items():
        if gid not in lib['gear']:
            lib['gear'][gid] = gear
            changed.append(f'item-library gear += {gid}')
    for pid, pet in PETS_LIBRARY.items():
        if pid not in lib['pets']:
            lib['pets'][pid] = pet
            changed.append(f'item-library pets += {pid}')
    _dump_min(lib_path, lib)

    rules_path = ROOT / 'client/rules.json'
    rules = _load(rules_path)
    if rules['cardDrops'].get('lord_of_death') != int(CARD_ID):
        rules['cardDrops']['lord_of_death'] = int(CARD_ID)
        changed.append('rules cardDrops lord_of_death -> 300298')
    if CARD_ID not in rules['cardIds'] and int(CARD_ID) not in rules['cardIds']:
        rules['cardIds'].append(CARD_ID)
        changed.append('rules cardIds += 300298')
    for pid, drop in PET_DROPS.items():
        if pid not in rules['petDrops']:
            rules['petDrops'][pid] = drop
            changed.append(f'rules petDrops += {pid}')
    _dump_pretty(rules_path, rules)

    manifest_path = ROOT / 'client/assets/manifest.json'
    manifest = _load(manifest_path)
    if CARD_ID not in manifest['cards']:
        manifest['cards'][CARD_ID] = CARD_MANIFEST
        changed.append('manifest cards += 300298')
    for gid, entry in GEAR_MANIFEST.items():
        if gid not in manifest['items']:
            manifest['items'][gid] = entry
            changed.append(f'manifest items += {gid}')
    _dump_pretty(manifest_path, manifest)

    rewards_path = ROOT / 'admin/rewards.json'
    rewards = _load(rewards_path)
    emerald = rewards['boss.emerald']
    if 'niflheim' not in emerald['stages']:
        emerald['stages'].append('niflheim')
        changed.append('rewards boss.emerald stages += niflheim')
    info = emerald.get('info', '')
    if info.startswith('第 3 階'):
        emerald['info'] = info.replace('第 3 階', '第 3、4 階', 1)
        changed.append('rewards boss.emerald info -> 第 3、4 階')
    _dump_min(rewards_path, rewards)

    art = _card_art()
    if art == 'created':
        changed.append('cards/300298.png created (placeholder art)')
    for gid, (src_png, src_art) in GEAR_ICON_PLACEHOLDERS.items():
        import shutil
        for src_name, dst_name in ((f'{src_png}.png', f'{gid}.png'),
                                   (f'{src_art}_art.png', f'{gid}_art.png')):
            dst = ROOT / 'client/assets/items' / dst_name
            if not dst.is_file():
                shutil.copyfile(ROOT / 'client/assets/items' / src_name, dst)
                changed.append(f'items/{dst_name} created (placeholder, '
                               f'copied from {src_name})')

    print('\n'.join(changed) if changed else 'already up to date')


if __name__ == '__main__':
    main()

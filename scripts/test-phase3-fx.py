"""Check converted layers, alpha, audio and render dark-background frame samples."""
from pathlib import Path
import argparse
import json
import runpy
import wave

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'client/assets'
RENDER = runpy.run_path(str(ROOT / 'scripts/render-str.py'))['render_frame']
FRAMES = {
    'dragon_breath': (0, 2, 4, 6, 8),
    'arrowstorm': (9, 14, 20, 30, 38),
    'tetra_cast': (2, 8, 15, 26, 38),
    'tetra_fire': (2, 6, 10, 15, 18),
    'tetra_water': (2, 6, 10, 15, 18),
    'tetra_wind': (2, 6, 10, 15, 18),
    'tetra_earth': (2, 6, 10, 15, 18),
    'armscannon_cast': (2, 5, 8, 12, 18),
    'armscannon': (2, 6, 10, 15, 21),
}


def main(save_sheet):
    manifest = json.loads((ASSETS / 'manifest.json').read_bytes())
    bg = (15, 22, 35, 255)
    size = 196
    sheet = Image.new('RGB', (5*size, len(FRAMES)*(size+20)), bg[:3])
    draw = ImageDraw.Draw(sheet)
    for row, (name, frames) in enumerate(FRAMES.items()):
        path = ASSETS / manifest['str']['str_'+name]
        data = json.loads(path.read_bytes())
        assert max(frames) <= data['maxKey']
        textures = {f for layer in data['layers'] for f in layer['tex']}
        assert textures == {p.name for p in path.parent.glob('*.png')}
        for file in textures:
            with Image.open(path.parent / file) as im:
                assert im.mode == 'RGBA'
                assert im.getextrema()[3][0] == 0, (name, file, 'opaque texture')
        stats = []
        for col, f in enumerate(frames):
            center, scale = (320, 250), .66
            if name == 'arrowstorm':
                center, scale = (320, 175), .41
            elif name.startswith('tetra_') and name != 'tetra_cast':
                center, scale = (320, 40), .247
            elif name == 'armscannon_cast':
                scale = .40
            frame = RENDER(path.parent, f, size, background=bg, center=center, scale=scale)
            difference = ImageChops.difference(frame.convert('RGB'), Image.new('RGB', frame.size, bg[:3]))
            stats.append(difference.getbbox())
            x, y = col*size, row*(size+20)
            sheet.paste(frame, (x, y+20))
            draw.text((x+6, y+3), f'{name}   {f}', fill='#c4dbef')
        assert all(box and min(box[:2]) > 0 and max(box[2:]) < size for box in stats), (name, stats)
        print(name, 'fps', round(data['fps'], 2), 'end', data['maxKey'], 'textures', len(textures), 'frames', frames)
    for key in ('dragon_breath', 'arrowstorm', 'wl_tetravortex'):
        with wave.open(str(ASSETS / manifest['sounds'][key])) as clip:
            assert clip.getframerate() == 22050 and clip.getsampwidth() == 2
            assert clip.getnchannels() == 1 and clip.getnframes() > 0
    if save_sheet:
        sheet.save(ROOT / 'docs/reviews/phase-3-effects.png', optimize=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sheet', action='store_true', help='Update the contact sheet in docs/reviews.')
    main(parser.parse_args().sheet)

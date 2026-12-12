"""Convert only the selected third-job skill effects from a supplied data.grf.

Run once with python scripts/phase3-fx-assets.py path/to/reference-assets/private.
The reproducible client build consumes only manifest.json and the converted files.
"""
import argparse
import io
import json
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory
import wave

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'client/assets'
ART = runpy.run_path(str(ROOT / 'scripts/phase3-art.py'))
STR = runpy.run_path(str(ROOT / 'scripts/convert-grf-str.py'))
STRS = {
    'str_arrowstorm': 'arrowstorm.str',
    'str_armscannon_cast': 'new_armscannon/new_armscannon_cast/new_armscannon_cast.str',
    'str_armscannon': 'mineffect/new_armscannon/new_armscannon_explosion/armscannon_explosion.str',
    **{f'str_tetra_{part}': f'mineffect/new_tetravortex/new_tetravortex_{part}/new_tetravortex_{part}.str'
       for part in ('cast', 'fire', 'water', 'wind', 'earth')},
}
SOUNDS = {
    'dragon_breath': 'data/wav/dragon_breath.wav',
    'wl_tetravortex': 'data/wav/effect/wl_tetravortex.wav',
}
BREATH = 'data/sprite/이팩트/m_ef05'


def convert_spr(grf, dest):
    """Encode the nine ACT poses as discrete STR keys for the native renderer."""
    images, palette = ART['sprites'](grf.get(BREATH + '.spr'))
    colors = ART['palette'](palette)
    sequences, delays = ART['actions'](grf.get(BREATH + '.act'))
    assert delays == [75] and len(sequences[0]) == 9
    dest.mkdir(parents=True, exist_ok=True)
    files, keys = {}, []
    for frame, (layers, _) in enumerate(sequences[0]):
        [(x, y, index, mirrored, sx, sy, rotation)] = layers
        assert not mirrored and sx == sy == 1 and not rotation
        im = images[index]
        if index not in files:
            files[index] = f't{len(files)}.png'
            ART['colored'](im, colors).save(dest / files[index])
        w, h = im.width / 2, im.height / 2
        keys.append(dict(f=frame, t=0, pos=[320+x, 320+y], xy=[-w, w, w, -w, -h, -h, h, h],
                         uv=[0, 1, 1, 0, 0, 0, 1, 1], c=[255]*4, a=0, af=list(files).index(index),
                         ani=0, d=0, add=False))
    # STR playback ends at the last key, so allow the final held pose its full duration.
    keys.append(dict(keys[-1], f=len(keys), c=[255, 255, 255, 0]))
    data = dict(fps=1000/delays[0], maxKey=len(keys)-1,
                layers=[dict(tex=list(files.values()), keys=keys)])
    (dest / 'str.json').write_text(json.dumps(data, separators=(',', ':')), encoding='utf8')


def convert_str(grf, private, name, dest):
    """Keep all intermediate STR, TGA and BMP files under the private input root."""
    path = 'data/texture/effect/' + name
    with TemporaryDirectory(prefix='phase3-fx-', dir=private) as scratch:
        src = Path(scratch) / Path(name).name
        src.write_bytes(grf.get(path))
        layers = STR['parse_binary_str'](src)['layers']
        for filename in {Path(t).name.lower() for layer in layers for t in layer['tex']}:
            tex = path.rsplit('/', 1)[0] + '/' + filename
            (src.parent / filename).write_bytes(grf.get(tex))
        STR['convert_str'](src, dest)
        # STR angles are turns of 1024, the shared player consumes degrees.
        # Mark only layers that need rotation around their authored pivot.
        out = dest / 'str.json'
        data = json.loads(out.read_bytes())
        for layer in data['layers']:
            if not any(k['a'] for k in layer['keys']):
                continue
            for key in layer['keys']:
                key['a'] *= 360/1024
                if not key['t']:
                    key['rotateOrigin'] = True
        out.write_text(json.dumps(data, separators=(',', ':')), 'utf8')


def main(private):
    grf = ART['Archive'](private)
    convert_spr(grf, ASSETS / 'str/str_dragon_breath')
    for key, source in STRS.items():
        convert_str(grf, private, source, ASSETS / 'str' / key)
    for key, source in SOUNDS.items():
        raw = grf.get(source)
        with wave.open(io.BytesIO(raw)) as audio:
            assert audio.getnchannels() == 1 and audio.getsampwidth() == 2
            assert audio.getframerate() == 22050 and audio.getnframes() > 0
        (ASSETS / 'sounds' / f'{key}.wav').write_bytes(raw)
    manifest = ASSETS / 'manifest.json'
    meta = json.loads(manifest.read_bytes())
    assert (ASSETS / meta['sounds']['arrowstorm']).read_bytes() == grf.get('data/wav/arrowstorm.wav')
    for key in ('str_dragon_breath', *STRS):
        meta['str'][key] = f'str/{key}/str.json'
    for key in SOUNDS:
        meta['sounds'][key] = f'sounds/{key}.wav'
    manifest.write_text(json.dumps(meta, ensure_ascii=False, indent=2)+'\n', 'utf8', newline='\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('private', type=Path)
    main(parser.parse_args().private)

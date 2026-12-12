"""Convert selected supplied GRF 2.0 character and monster parts to client atlases.

Run python scripts/phase3-art.py path/to/reference-assets/private
Requires the locally supplied GRF reader at muse-workspace/grf_extract.py.
Only converted sheets and action tables enter the game. Private inputs stay local.
"""
from pathlib import Path
import argparse
import importlib.util
import json
import mmap
import struct
import zlib

from PIL import Image, ImageOps, ImageDraw

ASSETS = Path(__file__).resolve().parents[1]/'client/assets'
BODIES = {
    'rune_knight':'룬나이트', 'rune_knight_ride':'룬나이트쁘띠',
    'royal_guard':'가드', 'royal_guard_ride':'그리폰가드', 'warlock':'워록',
    'ranger':'레인져', 'ranger_ride':'레인져늑대', 'arch_bishop':'아크비숍',
    'guillotine_cross':'길로틴크로스', 'mechanic':'미케닉', 'mechanic_ride':'마도기어',
    'kagerou':'kagerou', 'oboro':'oboro', 'rebellion':'리벨리온', 'sura':'슈라',
    'sorcerer':'소서러', 'shadow_chaser':'쉐도우체이서', 'geneticist':'제네릭',
    'maestro':'민스트럴', 'wanderer':'원더러',
}
MONSTERS = {'nidhogg_shadow':'s_nydhog', 'spl_pinguicula':'pinguicula',
            'spl_luciola':'luciola_vespa', 'spl_cornus':'cornus', 'spl_naga':'naga',
            'spl_tendrilrion':'tendrilrion'}
PLAYER = 'idle walk sit pickup ready attack hurt freeze dead freeze2 attack2 attack3 cast'.split()
MOB = 'idle walk attack hurt die'.split()


class Archive:
    def __init__(self, root):
        loader = importlib.util.spec_from_file_location('grf_reader',root/'muse-workspace/grf_extract.py')
        self.reader = importlib.util.module_from_spec(loader)
        loader.loader.exec_module(self.reader)
        with (root/'data.grf').open('rb') as f:
            self.data = mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ)
        header = self.reader.parse_header(self.data)
        assert header['version'] == 0x200
        pos = header['table_off'] + 46
        size = struct.unpack_from('<I',self.data,pos)[0]
        tab = zlib.decompress(self.data[pos+8:pos+8+size])
        pos = 0
        self.files = {}
        while pos < len(tab):
            end = tab.index(0,pos)
            name = tab[pos:end].decode('cp949','replace').lower().replace('\\','/')
            self.files[name] = struct.unpack_from('<IIIBI',tab,end+1)
            pos = end+18

    def get(self,name):
        n,full,real,flags,ofs = self.files[name]
        return self.reader.decrypt_and_inflate(self.data[ofs+46:ofs+46+full],flags,real,n)


def sprites(raw):
    assert raw[:4] == b'SP\x01\x02'
    count,colors = struct.unpack_from('<HH',raw,4)
    assert colors == 0, 'Unexpected RGBA frames'
    images = []
    pos = 8
    for _ in range(count):
        w,h,size = struct.unpack_from('<HHH',raw,pos)
        pos += 6
        end = pos + size
        pixels = bytearray()
        while pos < end:
            v = raw[pos]
            pos += 1
            if v:
                pixels.append(v)
            else:
                pixels.extend(bytes(raw[pos] or 1))
                pos += 1
        assert len(pixels) == w*h, (w,h,len(pixels))
        images.append(Image.frombytes('L',(w,h),bytes(pixels)))
    return images,raw[-1024:]


def actions(raw):
    assert raw[:4] == b'AC\x05\x02',raw[:4]
    count = struct.unpack_from('<H',raw,4)[0]
    pos = 16
    result = []
    def unpack(fmt):
        nonlocal pos
        values = struct.unpack_from('<'+fmt,raw,pos)
        pos += struct.calcsize('<'+fmt)
        return values
    for _ in range(count):
        frames = []
        for _ in range(unpack('I')[0]):
            pos += 32
            layers = []
            for _ in range(unpack('I')[0]):
                x,y,idx,mirror,color,sx,sy,rotation,kind,w,h = unpack('4i4sff4i')
                if idx >= 0:
                    assert kind == 0
                    layers.append((x,y,idx,mirror,sx,sy,rotation))
            sound,n = unpack('ii')
            anchors = [unpack('4i')[1:3] for _ in range(n)]
            frames.append((layers,anchors[0] if anchors else (0,0)))
        result.append(frames)
    sound_count, = unpack('i')
    pos += 40*sound_count
    delay = struct.unpack_from('<'+str(count)+'f',raw,pos)
    return result,[min(1000,max(25,round(d*25))) for d in delay]


def draw_frame(images,layers):
    parts = []
    for x,y,idx,mirror,sx,sy,rot in layers:
        im = images[idx]
        if not im.width or not im.height or not sx or not sy:
            continue
        if bool(mirror) != (sx < 0):
            im = ImageOps.mirror(im)
        if sy < 0:
            im = ImageOps.flip(im)
        if sx != 1 or sy != 1:
            im = im.resize((max(1,round(abs(sx)*im.width)),max(1,round(abs(sy)*im.height))),Image.Resampling.NEAREST)
        if rot:
            im = im.rotate(-rot,expand=True)
        parts.append((im,x-im.width//2,y-im.height//2))
    if not parts:
        return Image.new('L',(1,1)),0,0
    x0 = min(x for im,x,y in parts)
    y0 = min(y for im,x,y in parts)
    x1 = max(x+im.width for im,x,y in parts)
    y1 = max(y+im.height for im,x,y in parts)
    composite = Image.new('L',(x1-x0,y1-y0))
    for im,x,y in parts:
        composite.paste(im,(x-x0,y-y0),im.point(lambda v:255 if v else 0))
    box = composite.getbbox() or (0,0,1,1)
    return composite.crop(box),-x0-box[0],-y0-box[1]


def palette(raw):
    colors = bytearray(raw)
    colors[3::4] = bytes([0]+[255]*255)
    return Image.frombytes('RGBA',(256,1),bytes(colors))


def colored(im,pal):
    return Image.merge('RGBA',tuple(im.point(list(band.get_flattened_data())) for band in pal.split()))


def convert(grf,base,out,player=False,clothes=''):
    images,raw = sprites(grf.get(base+'.spr'))
    sequences,timings = actions(grf.get(base+'.act'))
    keys = PLAYER if player else MOB
    assert len(sequences) >= len(keys)*8,base
    meta = {'image':out.name+'.png','frames':[],'actions':{}}
    frames = []
    seen = {}
    for i,action in enumerate(keys):
        dirs = []
        for sequence in sequences[8*i:8*i+8]:
            ids = []
            for layers,(x,y) in sequence:
                key = tuple(layers)
                if key not in seen:
                    seen[key] = len(frames)
                    frames.append(draw_frame(images,layers))
                idx = seen[key]
                ids.append([idx,x,y] if player else idx)
            dirs.append(ids or ([[0,0,0]] if player else [0]))
        meta['actions'][action] = {'delay':timings[i*8],'dirs':dirs,'sounds':{}}
    x=y=row=0
    order = sorted(range(len(frames)),key=lambda idx:-frames[idx][0].height)
    placements = [None]*len(frames)
    for idx in order:
        frame,ax,ay = frames[idx]
        if x+frame.width>1536:
            x,y,row = 0,y+row+1,0
        placements[idx] = [x,y,frame.width,frame.height,ax,ay]
        row = max(row,frame.height)
        x += frame.width+1
    atlas = Image.new('L',(max(x+w for x,y,w,*_ in placements),y+row))
    for (frame,ax,ay),(x,y,*_) in zip(frames,placements):
        atlas.paste(frame,(x,y))
    meta['frames'] = placements
    pal = palette(raw)
    if player:
        blank = Image.new('L',atlas.size)
        png = Image.merge('RGBA',(atlas,blank,blank,atlas.point(lambda v:255 if v else 0)))
        sheet = Image.new('RGBA',(256,25))
        for idx in range(25):
            name = 'data/palette/몸/'+clothes+'_'+str(idx)+'.pal'
            sheet.paste(palette(grf.get(name)) if name in grf.files else pal,(0,idx))
        meta.update(palette=out.name+'.pal.png',palettes=4)
        sheet.save(out.parent/meta['palette'])
    else:
        png = colored(atlas,pal)
    png.save(out.with_suffix('.png'))
    out.with_suffix('.json').write_bytes(json.dumps(meta,separators=(',',':')).encode())
    return colored(frames[0][0],pal)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('private',type=Path)
    args = parser.parse_args()
    grf = Archive(args.private)
    path = ASSETS/'manifest.json'
    manifest = json.loads(path.read_bytes())
    previews = []
    for job,stem in BODIES.items():
        body = {}
        for gender,sex in [('m','남'),('f','여')]:
            base = 'data/sprite/인간족/몸통/'+sex+'/'+stem+'_'+sex
            if base+'.spr' not in grf.files:
                assert job in ('maestro','wanderer')
                continue
            file = 'parts/body_'+job+'_'+gender
            im = convert(grf,base,ASSETS/file,True,stem+'_'+sex)
            previews.append((job+' '+gender,im))
            body[gender] = dict(json=file+'.json',palettes=4)
        for gender in ('m','f'):
            body.setdefault(gender,next(iter(body.values())))
        manifest['characters']['bodies'][job] = body
    for job,stem in MONSTERS.items():
        file = 'sprites/'+job
        im = convert(grf,'data/sprite/몬스터/'+stem,ASSETS/file)
        previews.append((job,im))
        manifest['sprites'][job] = file+'.json'
    path.write_bytes((json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode())
    sheet = Image.new('RGB',(144*6,172*((len(previews)+5)//6)),'#39526c')
    draw = ImageDraw.Draw(sheet)
    for i,(name,im) in enumerate(previews):
        x,y = i%6*144,i//6*172
        im.thumbnail((142,144))
        sheet.paste(im,(x+72-im.width//2,y+144-im.height),im)
        draw.text((x+5,y+148),name)
    output = ASSETS.parents[1]/'var/phase3-art.png'
    output.parent.mkdir(exist_ok=True)
    sheet.save(output)
    print('Converted',len(previews),'sprite sheets')


if __name__ == '__main__':
    main()

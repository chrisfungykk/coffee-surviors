"""Build the Splendide crossing from local terrain swatches and field models.

A 96 x 96 isometric meadow. The two streams split at the centre. Their fords
connect wide kiting loops with a north/south shortcut. Heights, walk grid,
overview, shadows and model placements derive from the same coordinates.
Run with the same private reference directory as phase3-art.py.
"""
from io import BytesIO
import argparse
from pathlib import Path
import runpy
import json
import math
import shutil
import random

import numpy as np
from PIL import Image, ImageOps, ImageDraw, ImageFilter, ImageEnhance

source = runpy.run_path(str(Path(__file__).with_name('phase3-art.py')))
assets = source['ASSETS']
base = assets/'maps/geffen_field'
out = assets/'maps/splendide'
N = 96
R = N/2
pixels = 24
size = pixels*N
rng = random.Random(304)
read = lambda path: json.loads(path.read_bytes())


def write(path,data):
    path.write_bytes(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode())


def grid(n,vertices=False):
    line = np.arange(n+int(vertices),dtype=np.float32)
    coords = (line+(0 if vertices else .5))*(N/n)-R
    return np.meshgrid(coords,coords)


def shore(x,y):
    # Negative distance is water. Three crossings per river leave a side exit
    # from each narrow section. The central arena has a clear radius of 12.
    stream = np.abs(np.abs(x-2*np.sin(y/6))-(18+3.5*np.cos(y/9)))-2.3
    fords = np.minimum.reduce([np.abs(y-k)-w for k,w in [(-23,2.6),(0,3.1),(23,2.6)]])
    return np.maximum(stream,-fords)


def altitude(x,y):
    land = 1.6 + .6*np.sin(x/9)*np.cos(y/7) + .4*np.cos((x+y)/7)
    water = np.clip(.47-shore(x,y)*.51,0,1)
    bluff = np.maximum(np.abs(x),np.abs(y))-41
    return land+water*10-8*np.clip(bluff,0,4)


def road(x,y):
    axes = np.minimum(np.abs(x+1.25*np.sin(y/5)),np.abs(y-.6*np.sin(x/4)))
    ring = np.abs(np.hypot(x,y)-10)
    outer = np.minimum(np.abs(np.abs(y)-23),np.abs(np.abs(x)-30))
    return np.minimum(np.minimum(ring,axes),outer)


def heights(n,path):
    z=altitude(*grid(n,True))
    np.stack([z[:-1,:-1],z[:-1,1:],z[1:,:-1],z[1:,1:]],axis=-1).astype('<f').tofile(path)


def terrain(grf):
    def swatch(name):
        data = grf.get('data/texture/fild02/'+name+'.bmp')
        tile = Image.open(BytesIO(data)).convert('RGB').resize((192,192))
        return np.tile(np.asarray(tile,dtype=np.float32),(12,12,1))
    grass = swatch('jt_campf_002')
    path = swatch('jt_campf_001')
    moss = swatch('jt_spf007')
    x,y = grid(size)
    radius = np.hypot(x,y)
    distance = shore(x,y)
    edge = road(x,y)
    noise = .16*np.sin(x*3+y*4)+.13*np.cos(x*5-y*2)+.25*np.sin(y*2+x*.5)
    # Light jade turf with cool river banks and a golden sandstone trail.
    mix = (.26+.17*np.sin((x+noise)/2)*np.cos(y/3))[...,None]
    turf = (grass*(1-mix)+moss*mix)*np.array([.91,1.43,1.27],np.float32)+np.array([8,8,43],np.float32)
    track = np.maximum(np.clip(1.55-edge+noise,0,1),np.clip(5.7-radius+noise,0,1))[...,None]
    color = turf*(1-track)+path*track*np.array([.95,1.06,1.25],np.float32)
    border = np.clip(1.35-distance,0,1)[...,None]
    color = color*(1-border)+border*np.array([64,154,161],np.float32)
    im=Image.fromarray(np.clip(color,0,255).astype('uint8'))
    draw=ImageDraw.Draw(im,'RGBA')
    for _ in range(1600):
        ix=rng.randrange(size)
        iy=rng.randrange(size)
        if distance[iy,ix]<.4 or edge[iy,ix]<1.2 or radius[iy,ix]<6:continue
        petal=rng.choice(['#fbf6bf','#f8c9e0','#e4d4ff','#b9edf4'])
        for _ in range(rng.randrange(4,14)):
            a,b=ix+rng.randint(-24,24),iy+rng.randint(-16,16)
            draw.ellipse((a-2,b,a+2,b+3),fill=(12,64,54,85))
            draw.line((a-2,b,a+2,b),fill=petal,width=2)
            draw.line((a,b-2,a,b+2),fill=petal,width=2)
            draw.point((a,b),fill='#ffbd59')
    c=size//2
    for radius_px in [47,52,102,108,112]:
        draw.ellipse((c-radius_px,c-radius_px,c+radius_px,c+radius_px),outline=(83,72,52,154),width=2)
    for i in range(16):
        a=i*math.pi/8
        def point(r,t=0):
            return (c+r*math.sin(a+t),c+r*math.cos(a+t))
        draw.polygon([point(26),point(61,.14),point(100 if i%2==0 else 79),point(61,-.14)],
                     fill=(67,118,105,122),outline=(239,241,187,185),width=2)
        draw.line([point(26),point(89 if i%2==0 else 69)],fill=(252,225,151,195),width=2)
    im.quantize(192,method=Image.Quantize.FASTOCTREE,dither=Image.Dither.NONE).save(out/'atlas.png')
    uv=np.arange(N,dtype=np.float32)/N
    u,v=np.meshgrid(uv,uv)
    np.stack([u,v,u+1/N,v,u,v+1/N,u+1/N,v+1/N],axis=-1).astype('<f').tofile(out/'cells.bin')
    heights(N,out/'heights.bin')
    heights(2*N,out/'altitude.bin')
    (out/'walls.bin').write_bytes(b'')
    return im.resize((N*5,N*5),Image.Resampling.LANCZOS)


def place(overview):
    data = read(base/'models.json')
    data['light'].update(ambient=[.48,.48,.56],diffuse=[.93,1,.94])
    data['water'].update(level=6.5,alpha=.73)
    data['instances']=[]
    size=N*6
    shadow=Image.new('L',(size,size),242)
    shade=ImageDraw.Draw(shadow)
    draw=ImageDraw.Draw(overview,'RGBA')
    x,y=grid(N*2)
    walk=(shore(x,y)>.15)&(np.maximum(np.abs(x),np.abs(y))<40)
    def add(mid,px,py,k=1,block=0):
        z=float(altitude(np.array(px),np.array(py)))
        data['instances'].append({'m':mid,'pos':[round(px*10,3),round(z+.15,3),round(-py*10,3)],
            'rot':[0,rng.randrange(360),0],'scale':[k]*3})
        u,v=(px+R)*6,(py+R)*6
        r=8*k if block else 3*k
        shade.ellipse((u-r,v-r,u+r,v+r),fill=148 if block else 202)
        if block:
            walk[np.hypot(x-px,y-py)<block]=False
            u,v=(px+R)*5,(py+R)*5
            draw.ellipse((u-6,v-6,u+6,v+6),fill=(22,78,81,200))
            draw.ellipse((u-6,v-7,u+4,v+3),fill=(85,138,112,223))
    for _ in range(1150):
        px,py=rng.uniform(-44,44),rng.uniform(-44,44)
        if shore(px,py)<.2 or road(px,py)<1.5:continue
        if max(abs(px),abs(py))>=40:
            add(rng.randrange(5),px,py,round(rng.uniform(.86,1.42),2),.9)
        elif math.hypot(px,py)>7:
            add(rng.choice([6,14,16,17,18,19,20,21,22,23,24]),px,py,round(rng.uniform(.45,1),2))
    for side in (-1,1):
        for row in (-1,1):
            for a,b in [(6,15),(26,14),(35,28),(8,33),(33,5)]:
                add(rng.randrange(5),side*a,row*b,1.1,1)
            add(7,side*8,row*8,.76,.65)
            add(9,side*25,row*4,.8,.68)
    walk.astype('uint8').tofile(out/'walk.bin')
    shade=shadow.filter(ImageFilter.GaussianBlur(3))
    shade.convert('RGBA').save(out/'shadow.png')
    Image.new('RGBA',(size,size),'black').save(out/'light.png')
    write(out/'models.json',data)
    for group in ['water','models']:
        shutil.copytree(base/group,out/group,dirs_exist_ok=True)
    shutil.copyfile(base/'models.bin',out/'models.bin')
    write(out/'ambient.json',{'files':[],'emitters':[]})
    props=read(base/'map.json')
    props.update(name='splendide',width=N,height=N,start=[N,N])
    for key in ['collision','altitude']:
        props[key].update(w=N*2,h=N*2)
    write(out/'map.json',props)
    overview.save(out/'minimap.png')
    # Backdrop under the stage detail. Keep the left side clear for its label.
    backdrop=ImageEnhance.Brightness(overview.resize((960,540)).filter(ImageFilter.GaussianBlur(2))).enhance(.58)
    for name,x,y,scale in [('spl_cornus',735,431,2.8),('spl_pinguicula',532,472,2.35),('spl_luciola',442,277,1.8)]:
        metadata=read(assets/'sprites'/(name+'.json'))
        tile=Image.open(assets/'sprites'/metadata['image'])
        a,b,w,h,*_=metadata['frames'][0]
        frame=tile.crop((a,b,a+w,b+h)).resize((int(w*scale),int(h*scale)),Image.Resampling.NEAREST)
        backdrop.paste(frame,(x-frame.width//2,y-frame.height),frame)
    backdrop.save(assets/'stages/splendide.jpg',quality=92)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('private',type=Path)
    grf=source['Archive'](parser.parse_args().private)
    out.mkdir(exist_ok=True)
    place(terrain(grf))
    print('Built Splendide',N,'x',N,'cells')

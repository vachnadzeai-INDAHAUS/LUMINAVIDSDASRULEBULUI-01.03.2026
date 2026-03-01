import os, hashlib, subprocess
from PIL import Image, ImageDraw
from transitions import create_chained_xfade_slideshow, FFMPEG_BIN

base = os.path.dirname(__file__)
os.chdir(base)

# Build 10 mixed-aspect images
specs = [
    (1200,1600,'red'),   # 3:4
    (1600,1200,'green'), # 4:3
    (1080,1920,'blue'),  # 9:16
    (1920,1080,'yellow'),# 16:9
    (1080,1350,'purple'),# 4:5
    (1350,1080,'orange'),# 5:4
    (1000,1000,'cyan'),  # 1:1
    (1280,1707,'pink'),  # ~3:4
    (1707,1280,'gray'),  # ~4:3
    (900,1600,'brown')   # portrait
]
imgs=[]
for i,(w,h,c) in enumerate(specs):
    p=f'mix_{i}.png'
    im=Image.new('RGB',(w,h),c)
    d=ImageDraw.Draw(im)
    d.text((20,20),f'IMG{i+1} {w}x{h}',fill='white')
    im.save(p)
    imgs.append(p)

slide=3.0
tr=0.8

# A) fade
out_a='proof_fade_1x1.mp4'
clip=create_chained_xfade_slideshow(imgs,slide,tr,'fade',1080,1080,30,out_a)
clip.close()

# B) pixelize
out_b='proof_pixelize_1x1.mp4'
clip=create_chained_xfade_slideshow(imgs,slide,tr,'pixelize',1080,1080,30,out_b)
clip.close()

# midpoint first transition
offset1=(slide*1)-tr
t=offset1 + tr/2

fa='proof_fade_mid.png'
fb='proof_pixelize_mid.png'
subprocess.run([FFMPEG_BIN,'-y','-ss',str(t),'-i',out_a,'-vframes','1',fa],capture_output=True,check=True)
subprocess.run([FFMPEG_BIN,'-y','-ss',str(t),'-i',out_b,'-vframes','1',fb],capture_output=True,check=True)

def sha(p):
    with open(p,'rb') as f: return hashlib.sha256(f.read()).hexdigest()

ha=sha(fa)
hb=sha(fb)
print('offset1=',offset1,'t=',t)
print('fade_hash=',ha)
print('pixelize_hash=',hb)
print('different=',ha!=hb)

# keep outputs; cleanup only source synthetic imgs
for p in imgs:
    if os.path.exists(p):
        os.remove(p)

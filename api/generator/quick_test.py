import sys
sys.path.insert(0, r'C:\Users\User\Desktop\Lumina_Vids_Test_Application\api\generator')

from PIL import Image, ImageDraw
import hashlib
import subprocess
from transitions import create_chained_xfade_slideshow, FFMPEG_BIN

def get_hash(f):
    with open(f, 'rb') as fp:
        return hashlib.sha256(fp.read()).hexdigest()[:16]

# Create test images
imgs = []
for i, c in enumerate(['red', 'blue']):
    img = Image.new('RGB', (640, 480), c)
    ImageDraw.Draw(img).text((320, 240), f'IMG{i+1}', fill='white')
    p = f'test_{c}.png'
    img.save(p)
    imgs.append(p)

# Test parameters matching your example
slide, tr = 3.0, 2.0
mid = 2.0  # offset(1.0) + tr/2(1.0)

hashes = {}
for trans in ['fade', 'pixelize']:
    print(f"\nRendering {trans}...")
    out = f'out_{trans}.mp4'
    create_chained_xfade_slideshow(imgs, slide, tr, trans, 640, 480, 30, out)
    
    # Extract frame at midpoint
    frame = f'frame_{trans}.png'
    subprocess.run([FFMPEG_BIN, '-y', '-ss', str(mid), '-i', out, '-vframes', '1', frame], 
                   capture_output=True, check=True)
    hashes[trans] = get_hash(frame)
    print(f"  Hash: {hashes[trans]}")

print(f"\n{'='*50}")
if hashes['fade'] != hashes['pixelize']:
    print("SUCCESS! Transitions are visually different.")
else:
    print("FAIL: Transitions look identical!")

import sys
sys.path.insert(0, r'C:\Users\User\Desktop\Lumina_Vids_Test_Application\api\generator')

from PIL import Image, ImageDraw
import os
from transitions import create_chained_xfade_slideshow, FFMPEG_BIN
import subprocess

# Create test images
imgs = []
for i, c in enumerate(['red', 'blue']):
    img = Image.new('RGB', (640, 480), c)
    ImageDraw.Draw(img).text((320, 240), f'IMG{i+1}', fill='white')
    p = f'comp_{c}.png'
    img.save(p)
    imgs.append(p)

# Render with 3 DIFFERENT transitions
results = {}
for trans in ['fade', 'pixelize', 'wipeleft']:
    print(f"\nRendering {trans}...")
    out = f'comp_{trans}.mp4'
    clip = create_chained_xfade_slideshow(imgs, 3.0, 2.0, trans, 640, 480, 30, out)
    dur = clip.duration
    clip.close()
    
    # Extract frame at t=2.0s (middle of transition)
    frame = f'comp_frame_{trans}.png'
    subprocess.run([FFMPEG_BIN, '-y', '-ss', '2.0', '-i', out, '-vframes', '1', frame], 
                   capture_output=True)
    
    if os.path.exists(frame):
        import hashlib
        with open(frame, 'rb') as f:
            h = hashlib.sha256(f.read()).hexdigest()[:16]
        results[trans] = h
        print(f"  {trans}: duration={dur}s, frame_hash={h}")
    else:
        print(f"  {trans}: FAILED to extract frame")

print("\n" + "="*60)
print("COMPARISON:")
print("="*60)
for t, h in results.items():
    print(f"{t:12}: {h}")

# Check if all same or different
if len(set(results.values())) == 1:
    print("\n❌ ALL IDENTICAL - Backend is broken!")
elif len(set(results.values())) == len(results):
    print("\n✅ ALL DIFFERENT - Backend works correctly!")
else:
    print(f"\n⚠️  Only {len(set(results.values()))} unique out of {len(results)}")

import sys
import os
sys.path.insert(0, r'C:\Users\User\Desktop\Lumina_Vids_Test_Application\api\generator')

from PIL import Image, ImageDraw
from transitions import create_chained_xfade_slideshow, FFMPEG_BIN
import subprocess

# Test with exact values from screenshot: 3.0s per image, 0.8s transition
slide_dur = 3.0
trans_dur = 0.8
num_images = 3

print("="*60)
print("DURATION TEST")
print("="*60)
print(f"Settings:")
print(f"  Duration per Image: {slide_dur}s")
print(f"  Transition Duration: {trans_dur}s")
print(f"  Number of images: {num_images}")
print()

# Expected calculations:
input_duration = slide_dur + trans_dur
offset_1 = (slide_dur * 1) - trans_dur
offset_2 = (slide_dur * 2) - trans_dur
expected_total = slide_dur * num_images

print(f"Expected calculations:")
print(f"  Input duration (each image): {input_duration}s")
print(f"  Offset 1st transition: {offset_1}s")
print(f"  Offset 2nd transition: {offset_2}s")
print(f"  Expected total output: {expected_total}s")
print()

# Create test images
imgs = []
for i in range(num_images):
    img = Image.new('RGB', (640, 480), ['red', 'green', 'blue'][i])
    ImageDraw.Draw(img).text((320, 240), f'IMG {i+1}', fill='white')
    p = f'dur_test_{i}.png'
    img.save(p)
    imgs.append(p)

print("Rendering video...")
out = 'duration_test.mp4'
clip = create_chained_xfade_slideshow(imgs, slide_dur, trans_dur, 'fade', 640, 480, 30, out)
actual_duration = clip.duration
clip.close()

print(f"\nActual output duration: {actual_duration}s")
print(f"Expected: {expected_total}s")
print(f"Match: {'✅ YES' if abs(actual_duration - expected_total) < 0.5 else '❌ NO'}")

# Cleanup
for f in imgs + [out]:
    if os.path.exists(f):
        os.remove(f)

import sys
sys.path.insert(0, r'C:\Users\User\Desktop\Lumina_Vids_Test_Application\api\generator')

from PIL import Image, ImageDraw
from transitions import create_chained_xfade_slideshow
import os

# Test: 4 images, 3s each, 1.5s transition (like user's example)
num_images = 4
slide_dur = 3.0
trans_dur = 1.5

expected_total = (num_images * slide_dur) + ((num_images - 1) * trans_dur)
print(f"Test: {num_images} images")
print(f"  Image duration: {slide_dur}s")
print(f"  Transition: {trans_dur}s")
print(f"  Expected total: {expected_total}s")
print(f"  Calculation: ({num_images} × {slide_dur}) + ({num_images-1} × {trans_dur}) = {expected_total}")
print()

# Create test images
imgs = []
for i in range(num_images):
    img = Image.new('RGB', (640, 480), ['red', 'green', 'blue', 'yellow'][i])
    ImageDraw.Draw(img).text((320, 240), f'IMG {i+1}', fill='white')
    p = f'timing_test_{i}.png'
    img.save(p)
    imgs.append(p)

# Render
out = 'timing_test.mp4'
clip = create_chained_xfade_slideshow(imgs, slide_dur, trans_dur, 'fade', 640, 480, 30, out)
actual_duration = clip.duration
clip.close()

print(f"Actual duration: {actual_duration}s")
print(f"Match: {'✅ YES!' if abs(actual_duration - expected_total) < 0.5 else '❌ NO'}")

# Cleanup
for f in imgs + [out]:
    if os.path.exists(f):
        os.remove(f)

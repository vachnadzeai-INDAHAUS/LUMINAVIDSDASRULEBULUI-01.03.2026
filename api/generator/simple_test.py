import sys
sys.path.insert(0, r'C:\Users\User\Desktop\Lumina_Vids_Test_Application\api\generator')

from PIL import Image, ImageDraw
from transitions import create_chained_xfade_slideshow

# Create test images
imgs = []
for i, c in enumerate(['red', 'blue']):
    img = Image.new('RGB', (640, 480), c)
    ImageDraw.Draw(img).text((320, 240), f'IMG{i+1}', fill='white')
    p = f'test_{c}.png'
    img.save(p)
    imgs.append(p)

# Render both transitions
for trans in ['fade', 'pixelize']:
    print(f"\nRendering {trans}...")
    out = f'out_{trans}.mp4'
    clip = create_chained_xfade_slideshow(imgs, 3.0, 2.0, trans, 640, 480, 30, out)
    print(f"  Duration: {clip.duration}s")
    clip.close()

print("\n✅ Both renders completed successfully!")

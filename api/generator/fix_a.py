import os
import sys

with open('transitions.py', 'r', encoding='utf-8') as f:
    content = f.read()

idx = content.find('def create_chained_xfade_slideshow')

new_func = """def create_chained_xfade_slideshow(image_paths, duration_per_image, trans_duration, transition_type, w, h, fps, output_path):
    import tempfile, shutil
    import subprocess
    
    if transition_type not in ALLOWED_TRANSITIONS:
        print(f"[WARNING] Unknown transition '{transition_type}', falling back to 'fade'")
        transition_type = 'fade'
        
    num_images = len(image_paths)
    if num_images < 2:
        raise ValueError("Need at least 2 images")
        
    print(f"[RENDER INFO] transition_id='{transition_type}', WxH={w}x{h}, slideDur={duration_per_image}, trDur={trans_duration}")
    
    # Calculate duration for each input (slide time + transition overlap)
    input_duration = duration_per_image + trans_duration
        
    cmd = [FFMPEG_BIN, '-y']
    
    # Add inputs with -t to limit duration
    for img in image_paths:
        cmd.extend(['-t', str(input_duration), '-i', img])
        
    filter_parts = []
    
    # SOLUTION A: In-filter normalization with EXACT order:
    # settb=AVTB -> setpts=PTS-STARTPTS -> fps=30 -> scale/crop -> format
    for i in range(num_images):
        filter_parts.append(
            f"[{i}:v]settb=AVTB,setpts=PTS-STARTPTS,fps={fps},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},format=yuv420p[v{i}]"
        )
        
    # Chain xfades with sequential naming
    last_out = "[v0]"
    for i in range(1, num_images):
        current_in = f"[v{i}]"
        next_out = f"[x{i}]" if i < num_images - 1 else "[outv]"
        offset = (duration_per_image * i) - trans_duration
        
        filter_parts.append(
            f"{last_out}{current_in}xfade=transition={transition_type}:duration={trans_duration}:offset={offset}{next_out}"
        )
        last_out = next_out
        
    filter_complex = ";".join(filter_parts)
    print(f"[FFMPEG COMMAND] {' '.join(cmd)}")
    print(f"[FILTER_COMPLEX] {filter_complex}")
    
    cmd.extend(['-filter_complex', filter_complex])
    
    cmd.extend([
        '-map', '[outv]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', str(fps), 
        '-preset', 'fast', output_path
    ])
    
    res = subprocess.run(cmd, capture_output=True, text=True)
    
    if res.returncode != 0:
        print(f"[FFMPEG ERROR] {res.stderr}")
        raise RuntimeError(f"FFmpeg xfade failed: {res.stderr[:500]}")
    
    print(f"[SUCCESS] Rendered to {output_path}")
        
    from moviepy.editor import VideoFileClip
    return VideoFileClip(output_path)
"""

if idx != -1:
    with open('transitions.py', 'w', encoding='utf-8') as f:
        f.write(content[:idx] + new_func)
    print("SOLUTION A: In-filter normalization with exact order implemented")
else:
    print("Function not found!")

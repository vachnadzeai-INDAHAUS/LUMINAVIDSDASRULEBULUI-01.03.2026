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
        
    temp_dir = tempfile.mkdtemp(prefix='xfade_clips_')
    temp_videos = []
    
    # 1. Pre-render stable video clips with Cover Crop
    clip_dur = duration_per_image + trans_duration
    for i, img in enumerate(image_paths):
        out_v = os.path.join(temp_dir, f"clip_{i}.mp4")
        cmd_clip = [
            FFMPEG_BIN, '-y', 
            '-loop', '1', '-framerate', str(fps), '-t', str(clip_dur), 
            '-i', img,
            '-vf', f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1,format=yuv420p",
            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', str(fps), '-preset', 'ultrafast',
            out_v
        ]
        subprocess.run(cmd_clip, capture_output=True, check=True)
        temp_videos.append(out_v)
        
    print(f"[FFMPEG] Pre-rendered {num_images} intermediate clips smoothly.")
        
    # 2. Chain them with xfade
    cmd = [FFMPEG_BIN, '-y']
    for v in temp_videos:
        cmd.extend(['-i', v])
        
    filter_parts = []
    for i in range(num_images):
        filter_parts.append(f"[{i}:v]fps={fps},settb=AVTB,setpts=PTS-STARTPTS[v{i}]")
        
    last_out = "[v0]"
    for i in range(1, num_images):
        current_in = f"[v{i}]"
        next_out = f"[v0{i}]" if i < num_images - 1 else "[outv]"
        offset = (duration_per_image * i) - trans_duration
        filter_parts.append(
            f"{last_out}{current_in}xfade=transition={transition_type}:duration={trans_duration}:offset={offset}{next_out}"
        )
        last_out = next_out
        
    filter_complex = ";".join(filter_parts)
    print(f"[FILTER_COMPLEX] {filter_complex}")
    
    cmd.extend(['-filter_complex', filter_complex])
    
    cmd.extend([
        '-map', '[outv]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', str(fps), '-preset', 'fast', output_path
    ])
    
    res = subprocess.run(cmd, capture_output=True, text=True)
    shutil.rmtree(temp_dir, ignore_errors=True)
    
    if res.returncode != 0:
        print(f"[FFMPEG ERROR] {res.stderr}")
        raise RuntimeError("FFmpeg chained xfade failed")
        
    from moviepy.editor import VideoFileClip
    return VideoFileClip(output_path)
"""

if idx != -1:
    with open('transitions.py', 'w', encoding='utf-8') as f:
        f.write(content[:idx] + new_func)
    print("Replaced successfully")
else:
    print("Function not found!")

import numpy as np
from moviepy.editor import CompositeVideoClip, VideoClip, ImageClip
from PIL import Image

def slide_transition(clip1, clip2, duration=1.0, direction='left'):
    w, h = clip1.size
    c1 = clip1.set_duration(duration)
    c2 = clip2.set_duration(duration)

    if direction == 'left':
        pos1 = lambda t: (int(-w * (t / duration)), 0)
        pos2 = lambda t: (int(w * (1 - t / duration)), 0)
    elif direction == 'right':
        pos1 = lambda t: (int(w * (t / duration)), 0)
        pos2 = lambda t: (int(-w * (1 - t / duration)), 0)
    elif direction == 'up':
        pos1 = lambda t: (0, int(-h * (t / duration)))
        pos2 = lambda t: (0, int(h * (1 - t / duration)))
    elif direction == 'down':
        pos1 = lambda t: (0, int(h * (t / duration)))
        pos2 = lambda t: (0, int(-h * (1 - t / duration)))
    else:
        return clip1

    c1 = c1.set_position(pos1)
    c2 = c2.set_position(pos2)
    return CompositeVideoClip([c1, c2], size=(w, h))

def zoom_transition(clip1, clip2, duration=1.0, mode='in'):
    w, h = clip1.size
    c1 = clip1.set_duration(duration)
    c2 = clip2.set_duration(duration)

    if mode == 'in':
        # Zoom IN to incoming (c2 scales 0->1)
        def make_scale(t):
            return 0.01 + 0.99 * (t / duration)
        c2 = c2.resize(make_scale).set_position('center')
        return CompositeVideoClip([c1, c2], size=(w, h))
    elif mode == 'out':
        # Zoom OUT outgoing (c1 scales 1->0)
        def make_scale(t):
            return 1.0 - 0.99 * (t / duration)
        c1 = c1.resize(make_scale).set_position('center')
        return CompositeVideoClip([c2, c1], size=(w, h))
    return clip1

def wipe_transition(clip1, clip2, duration=1.0, direction='left'):
    w, h = clip1.size
    c1 = clip1.set_duration(duration)
    c2 = clip2.set_duration(duration)

    def make_mask_frame(t):
        progress = t / duration
        mask = np.zeros((h, w), dtype=float)
        if direction == 'left': # Reveal from right
            start_x = int(w * (1 - progress))
            mask[:, start_x:] = 1.0
        elif direction == 'right':
            end_x = int(w * progress)
            mask[:, :end_x] = 1.0
        elif direction == 'up':
            start_y = int(h * (1 - progress))
            mask[start_y:, :] = 1.0
        elif direction == 'down':
            end_y = int(h * progress)
            mask[:end_y, :] = 1.0
        return mask

    mask_clip = VideoClip(make_mask_frame, duration=duration, ismask=True)
    c2_masked = c2.set_mask(mask_clip)
    return CompositeVideoClip([c1, c2_masked], size=(w, h))

def circle_transition(clip1, clip2, duration=1.0, mode='open'):
    w, h = clip1.size
    c1 = clip1.set_duration(duration)
    c2 = clip2.set_duration(duration)

    max_radius = np.sqrt((w/2)**2 + (h/2)**2)

    def make_mask_frame(t):
        progress = t / duration
        Y, X = np.ogrid[:h, :w]
        dist_sq = (X - w/2)**2 + (Y - h/2)**2

        if mode == 'open':
            # Reveal c2 from center
            r = max_radius * progress
            mask = (dist_sq <= r**2).astype(float)
        else:
            # Close c2 from edges
            r = max_radius * (1 - progress)
            mask = (dist_sq >= r**2).astype(float)

        return mask

    mask_clip = VideoClip(make_mask_frame, duration=duration, ismask=True)
    c2_masked = c2.set_mask(mask_clip)
    return CompositeVideoClip([c1, c2_masked], size=(w, h))

def pixelate_transition(clip1, clip2, duration=1.0):
    w, h = clip1.size
    c1 = clip1.set_duration(duration)
    c2 = clip2.set_duration(duration)

    def filter(get_frame, t):
        if t < duration / 2:
            img = c1.get_frame(t)
            p = t / (duration/2)
            ratio = 1.0 - 0.95 * p
        else:
            img = c2.get_frame(t)
            p = (t - duration/2) / (duration/2)
            ratio = 0.05 + 0.95 * p

        new_w = int(max(1, w * ratio))
        new_h = int(max(1, h * ratio))

        pil_img = Image.fromarray(img)
        pil_small = pil_img.resize((new_w, new_h), resample=Image.NEAREST)
        pil_back = pil_small.resize((w, h), resample=Image.NEAREST)
        return np.array(pil_back)

    return VideoClip(lambda t: filter(None, t), duration=duration)

def spin_transition(clip1, clip2, duration=1.0, mode='in'):
    w, h = clip1.size
    c1 = clip1.set_duration(duration)
    c2 = clip2.set_duration(duration)

    if mode == 'in':
        c2_rotated = c2.rotate(lambda t: 360 * (1 - t/duration), expand=False)
        c2_scaled = c2_rotated.resize(lambda t: 0.01 + 0.99*(t/duration))
        c2_final = c2_scaled.set_position('center')
        return CompositeVideoClip([c1, c2_final], size=(w,h))
    elif mode == 'out':
        c1_rotated = c1.rotate(lambda t: 360 * (t/duration), expand=False)
        c1_scaled = c1_rotated.resize(lambda t: 1.0 - 0.99*(t/duration))
        c1_final = c1_scaled.set_position('center')
        return CompositeVideoClip([c2, c1_final], size=(w,h))

def fly_transition(clip1, clip2, duration=1.0, mode='in'):
    w, h = clip1.size
    c1 = clip1.set_duration(duration)
    c2 = clip2.set_duration(duration)

    if mode == 'in':
        c2_anim = c2.resize(lambda t: 0.01 + 0.99*(t/duration))
        def pos_func(t):
            p = t/duration
            s = 0.01 + 0.99*p
            curr_w, curr_h = w*s, h*s
            center_x = (w/2) * p
            center_y = (h/2) * p
            return (int(center_x - curr_w/2), int(center_y - curr_h/2))
        c2_final = c2_anim.set_position(pos_func)
        return CompositeVideoClip([c1, c2_final], size=(w,h))
    elif mode == 'out':
        c1_anim = c1.resize(lambda t: 1.0 - 0.99*(t/duration))
        def pos_func(t):
            p = t/duration
            s = 1.0 - 0.99*p
            curr_w, curr_h = w*s, h*s
            center_x = (w/2) + (w/2)*p
            center_y = (h/2) - (h/2)*p
            return (int(center_x - curr_w/2), int(center_y - curr_h/2))
        c1_final = c1_anim.set_position(pos_func)
        return CompositeVideoClip([c2, c1_final], size=(w,h))

def page_curl_transition(clip1, clip2, duration=1.0):
    w, h = clip1.size
    c1 = clip1.set_duration(duration)
    c2 = clip2.set_duration(duration)

    def make_mask(t):
        p = t / duration
        limit = (w + h) * (1 - p * 1.5) + (w+h)*0.25
        Y, X = np.ogrid[:h, :w]
        mask = (X + Y < limit).astype(float)
        return mask

    mask_clip = VideoClip(make_mask, duration=duration, ismask=True)
    c1_masked = c1.set_mask(mask_clip)
    return CompositeVideoClip([c2, c1_masked], size=(w,h))

def ripple_transition(clip1, clip2, duration=1.0):
    w, h = clip1.size
    c1 = clip1.set_duration(duration)
    c2 = clip2.set_duration(duration)

    def make_mask(t):
        p = t / duration
        Y, X = np.ogrid[:h, :w]
        limit = w * p
        wave = 20 * np.sin(Y / 20.0 + t * 10)
        mask = (X < (limit + wave)).astype(float)
        return mask

    mask_clip = VideoClip(make_mask, duration=duration, ismask=True)
    c2_masked = c2.set_mask(mask_clip)
    return CompositeVideoClip([c1, c2_masked], size=(w,h))


import subprocess
import os

FFMPEG_BIN = os.environ.get('FFMPEG_BINARY', 'ffmpeg')

ALLOWED_TRANSITIONS = {
    'fade', 'fadeblack', 'fadewhite', 'dissolve', 'distance',
    'smoothleft', 'smoothright', 'smoothup', 'smoothdown',
    'wipeleft', 'wiperight', 'hlslice', 'vuslice',
    'pixelize', 'hblur', 'radial', 'circlecrop', 'circleclose', 'rectcrop',
    'slidedown', 'slideup', 'slideleft', 'squeezevert', 'squeezehorz'
}

def create_chained_xfade_slideshow(
    image_paths,
    duration_per_image,
    trans_duration,
    transition_type,
    w,
    h,
    fps,
    output_path,
    fit_threshold=0.07,
    debug_fit_overlay=False,
    panorama_frame=False,
):
    import subprocess
    import math
    from PIL import Image, ImageOps

    if transition_type not in ALLOWED_TRANSITIONS:
        print(f"[WARNING] Unknown transition '{transition_type}', falling back to 'fade'")
        transition_type = 'fade'

    num_images = len(image_paths)
    if num_images < 2:
        raise ValueError("Need at least 2 images")

    print("[PIPELINE_VERSION] mixed-fit-xfade-v3-loop-per-input")
    print(f"[RENDER INFO] transition_id='{transition_type}', WxH={w}x{h}, slideDur={duration_per_image}, trDur={trans_duration}")

    # As requested: one ffmpeg run directly from image inputs
    # Per-image input options must be before each -i
    input_duration = duration_per_image + trans_duration

    cmd = [FFMPEG_BIN, '-y']
    fit_modes = []
    matte_colors = []
    target_aspect = w / h

    for idx, src in enumerate(image_paths):
        src_str = str(src)
        # CRITICAL: per-input loop/t/framerate must be BEFORE each -i
        cmd.extend(['-loop', '1', '-t', str(input_duration), '-framerate', str(fps), '-i', src_str])

        with Image.open(src_str) as im_raw:
            raw_w, raw_h = im_raw.width, im_raw.height
            im = ImageOps.exif_transpose(im_raw).convert('RGB')
            ow, oh = im.width, im.height

            # Fast matte color (32x32 average)
            small = im.resize((32, 32), Image.BILINEAR)
            pixels = list(small.getdata())
            r = int(sum(p[0] for p in pixels) / len(pixels))
            g = int(sum(p[1] for p in pixels) / len(pixels))
            b = int(sum(p[2] for p in pixels) / len(pixels))
            matte_hex = f"#{r:02X}{g:02X}{b:02X}"

        img_aspect = ow / oh if oh else target_aspect
        mismatch = abs(math.log((img_aspect) / (target_aspect)))
        mode = 'COVER' if mismatch <= float(fit_threshold) else 'PANORAMA'
        fit_modes.append(mode)
        matte_colors.append(matte_hex)

        print(f"[ASPECT] idx={idx} rawWxH={raw_w}x{raw_h} orientedWxH={ow}x{oh} img_aspect={img_aspect:.5f}")
        print(f"[FIT] idx={idx} mode={mode} img_aspect={img_aspect:.5f} target_aspect={target_aspect:.5f} mismatch={mismatch:.5f} threshold={float(fit_threshold):.3f}")
        if mode == 'PANORAMA':
            print(f"[MATTE] idx={idx} color={matte_hex}")

    # Validation guard: verify first inputs are truly looped (not 0.03s single-frame)
    def _parse_duration_to_seconds(s):
        try:
            hh, mm, ss = s.strip().split(':')
            return int(hh) * 3600 + int(mm) * 60 + float(ss)
        except Exception:
            return None

    import re
    for probe_idx in range(min(2, len(image_paths))):
        probe_src = str(image_paths[probe_idx])
        probe_cmd = [
            FFMPEG_BIN,
            '-loop', '1', '-t', str(input_duration), '-framerate', str(fps), '-i', probe_src,
            '-f', 'null', '-'
        ]
        probe = subprocess.run(probe_cmd, capture_output=True, text=True)

        # NOTE: image2 demuxer still prints input Duration=0.03 even when looped.
        # So we validate by processed output time from ffmpeg stats lines.
        processed_sec = 0.0
        for m in re.finditer(r"time=(\d{2}:\d{2}:\d{2}(?:\.\d+)?)", probe.stderr or ""):
            t = _parse_duration_to_seconds(m.group(1))
            if t is not None:
                processed_sec = max(processed_sec, t)

        print(f"[INPUT_PROBE] idx={probe_idx} path={probe_src} processed_time={processed_sec}")
        if processed_sec < (input_duration - 0.1):
            raise RuntimeError(
                "Images are not looped; missing -loop 1 -t -framerate per input. "
                f"idx={probe_idx} processed_time={processed_sec:.2f} expected>={input_duration - 0.1:.2f}"
            )

    filter_parts = []

    # Per-input normalization with required ordering
    for i in range(num_images):
        if fit_modes[i] == 'COVER':
            vf = (
                f"[{i}:v]settb=1/30,setpts=PTS-STARTPTS,fps=30,"
                f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},"
                f"format=yuv420p,setsar=1"
            )
            if debug_fit_overlay:
                vf += ",drawtext=text='COVER':x=20:y=20:fontsize=40:fontcolor=white:box=1:boxcolor=black@0.55"
            vf += f"[v{i}]"
            filter_parts.append(vf)
        else:
            # FFmpeg filter parser treats # as comment in some contexts, so use 0xRRGGBB in filter.
            matte_hex = matte_colors[i]  # e.g. #AABBCC (logged)
            matte_ff = "0x" + matte_hex.lstrip('#')

            vf = (
                f"[{i}:v]settb=1/30,setpts=PTS-STARTPTS,fps=30,"
                f"scale={w}:{h}:force_original_aspect_ratio=decrease"
            )

            # Optional thin frame around centered image (no blur, fast)
            if panorama_frame:
                vf += ",pad=iw+6:ih+6:3:3:color=0xEAEAEA"

            vf += (
                f",pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color={matte_ff},"
                f"format=yuv420p,setsar=1"
            )

            if debug_fit_overlay:
                vf += ",drawtext=text='PANORAMA':x=20:y=20:fontsize=40:fontcolor=white:box=1:boxcolor=black@0.55"
            vf += f"[v{i}]"
            filter_parts.append(vf)

    # Chain xfade (N-1) with same transition id everywhere
    last_out = "[v0]"
    for k in range(1, num_images):
        current_in = f"[v{k}]"
        next_out = f"[x{k}]" if k < num_images - 1 else "[outv]"
        offset = (duration_per_image * k) - trans_duration
        filter_parts.append(
            f"{last_out}{current_in}xfade=transition={transition_type}:duration={trans_duration}:offset={offset}{next_out}"
        )
        last_out = next_out

    filter_complex = ";".join(filter_parts)

    # Required reproducibility logs
    print(f"[FFMPEG COMMAND] {' '.join(cmd)}")
    print(f"[FILTER_COMPLEX] {filter_complex}")

    cmd.extend(['-filter_complex', filter_complex])

    total_duration = (duration_per_image * num_images) + (trans_duration * (num_images - 1))
    cmd.extend([
        '-map', '[outv]',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-r', '30',
        '-t', str(total_duration),
        '-preset', 'fast',
        '-crf', '18',
        output_path
    ])

    # Print full final command (with filter/output args)
    print(f"[FFMPEG FULL CMD] {' '.join(cmd)}")

    res = subprocess.run(cmd, capture_output=True, text=True)

    if res.returncode != 0:
        stderr_tail = "\n".join((res.stderr or "").splitlines()[-120:])
        print(f"[FFMPEG ERROR]\n{stderr_tail}")
        raise RuntimeError(f"FFmpeg xfade failed:\n{stderr_tail}")

    print(f"[SUCCESS] Rendered to {output_path}")

    from moviepy.editor import VideoFileClip
    return VideoFileClip(output_path)



import subprocess
import json

video = r"C:\Users\User\Desktop\Lumina_Vids_Test_Application\outputs\job_1772280756983\job_1772280756983_TIKTOK_9x16.mp4"

# Extract frame info every 0.1 seconds to detect transitions
print("Analyzing video frames every 0.1s to detect transition timing...")
print("="*70)

results = []
for i in range(0, 180, 1):  # 0 to 18 seconds, step 0.1
    time_sec = i / 10.0
    cmd = [
        'ffprobe', '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'frame=pkt_pts_time,pict_type',
        '-read_intervals', f'{time_sec}%+0.1',
        '-of', 'json',
        video
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=5)
        data = json.loads(result.stdout)
        if data.get('frames'):
            for frame in data['frames']:
                pts_time = float(frame.get('pkt_pts_time', 0))
                results.append((pts_time, frame.get('pict_type', 'N/A')))
    except:
        pass

# Show frame times
print(f"{'Time (s)':<12} {'Frame Type':<12}")
print("-"*30)
for t, ftype in results[:50]:  # Show first 50 frames
    print(f"{t:<12.3f} {ftype:<12}")

print(f"\nTotal frames analyzed: {len(results)}")
print(f"Expected duration: 18.0s")
print(f"Actual frame count at 30fps: ~{len(results)} frames")

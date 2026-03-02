import React, { useMemo, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize2, Minimize2 } from 'lucide-react';

type Props = {
  src: string;
  className?: string;
};

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

const CustomVideoPlayer: React.FC<Props> = ({ src, className }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const progress = useMemo(() => {
    if (!duration) return 0;
    return Math.min(100, Math.max(0, (currentTime / duration) * 100));
  }, [currentTime, duration]);

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      try {
        await video.play();
      } catch {
        // ignore autoplay/play promise errors
      }
    } else {
      video.pause();
    }
  };

  const onSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video || !duration) return;
    const pct = Number(e.target.value);
    const nextTime = (pct / 100) * duration;
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const onVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    const v = Number(e.target.value);
    setVolume(v);
    if (video) video.volume = v;
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.volume === 0) {
      video.volume = volume > 0 ? volume : 1;
      setVolume(video.volume);
    } else {
      video.volume = 0;
      setVolume(0);
    }
  };

  const toggleFullscreen = async () => {
    const wrap = videoRef.current?.parentElement;
    if (!wrap) return;
    if (!document.fullscreenElement) {
      try {
        await wrap.requestFullscreen();
        setIsFullscreen(true);
      } catch {
        // ignore
      }
    } else {
      try {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className={`relative w-full h-full rounded bg-gradient-to-br from-[#0f172a] via-[#111827] to-[#1e293b] ${className || ''}`}>
      <video
        ref={videoRef}
        className="w-full h-full object-contain"
        src={src}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime((e.target as HTMLVideoElement).currentTime)}
        onLoadedMetadata={(e) => setDuration((e.target as HTMLVideoElement).duration || 0)}
      />

      <div className="absolute z-20 bottom-0 left-0 right-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-2">
        <input
          type="range"
          min={0}
          max={100}
          step={0.1}
          value={progress}
          onChange={onSeek}
          className="w-full accent-[#F97316]"
        />

        <div className="flex items-center justify-between mt-1 text-white text-xs">
          <div className="flex items-center gap-2">
            <button onClick={togglePlay} className="hover:text-[#F97316]" type="button">
              {isPlaying ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button onClick={toggleMute} className="hover:text-[#F97316]" type="button">
              {volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={onVolume}
              className="w-16 accent-[#F97316]"
            />
            <span>{formatTime(currentTime)} / {formatTime(duration)}</span>
          </div>

          <button onClick={toggleFullscreen} className="hover:text-[#F97316]" type="button">
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CustomVideoPlayer;

@echo off
echo =========================================
echo VIDEO TIMING ANALYSIS
echo =========================================
echo.
echo Extracting frames at key timestamps...
echo.

set VIDEO=C:\Users\User\Desktop\Lumina_Vids_Test_Application\outputs\job_1772280756983\job_1772280756983_TIKTOK_9x16.mp4

rem Extract frames at each second to analyze timing
ffmpeg -ss 0 -i "%VIDEO%" -vframes 1 -y frame_0s.png 2>nul
ffmpeg -ss 1 -i "%VIDEO%" -vframes 1 -y frame_1s.png 2>nul
ffmpeg -ss 2 -i "%VIDEO%" -vframes 1 -y frame_2s.png 2>nul
ffmpeg -ss 2.5 -i "%VIDEO%" -vframes 1 -y frame_2.5s.png 2>nul
ffmpeg -ss 3 -i "%VIDEO%" -vframes 1 -y frame_3s.png 2>nul
ffmpeg -ss 3.5 -i "%VIDEO%" -vframes 1 -y frame_3.5s.png 2>nul
ffmpeg -ss 4 -i "%VIDEO%" -vframes 1 -y frame_4s.png 2>nul
ffmpeg -ss 5 -i "%VIDEO%" -vframes 1 -y frame_5s.png 2>nul
ffmpeg -ss 6 -i "%VIDEO%" -vframes 1 -y frame_6s.png 2>nul

echo.
echo Frame sizes (larger = more complex image):
echo ----------------------------------------
for %%f in (frame_*.png) do (
    for %%a in (%%f) do echo %%~nxf: %%~za bytes
)

echo.
echo =========================================
echo EXPECTED TIMELINE (3s per image, 0.8s transition):
echo =========================================
echo 0.0s - 2.2s  : Image 1 (full)
echo 2.2s - 3.0s  : Transition 1 (0.8s)
echo 3.0s - 5.2s  : Image 2 (full)
echo 5.2s - 6.0s  : Transition 2 (0.8s)
echo 6.0s - 8.2s  : Image 3 (full)
echo ...
echo.
echo If transition starts BEFORE 2.2s or lasts MORE than 0.8s, there's a bug!
echo =========================================

pause

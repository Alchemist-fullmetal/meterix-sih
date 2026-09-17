@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo ==========================================
echo   METERIX FULLSTACK V1.6 - LOCAL STOP
echo ==========================================
echo.

where node >nul 2>nul || (
  echo [ERROR] Node.js was not found.
  pause
  exit /b 1
)

echo [STOP] Looking for Meterix services on ports 4000 and 5173...
node scripts\reclaim-meterix-ports.mjs
if errorlevel 1 (
  echo.
  echo [FAIL] An unknown process is using a Meterix port. Nothing unknown was terminated.
  pause
  exit /b 1
)

echo.
echo [OK] Meterix development ports are clear.
pause
exit /b 0

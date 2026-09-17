@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo ==========================================
echo   METERIX FULLSTACK V1.6 - VERIFY
echo ==========================================
echo.

where node >nul 2>nul || (
  echo [ERROR] Node.js was not found.
  pause
  exit /b 1
)

if not exist "node_modules\@nestjs\core\package.json" (
  echo [SETUP] Installing workspace dependencies...
  call npm install
  if errorlevel 1 goto :failed
)

call npm run verify:static || goto :failed
call npm run typecheck || goto :failed
call npm run build || goto :failed

echo.
echo [PASS] Static checks, typecheck and frontend/backend builds passed.
echo.
echo For the real PostgreSQL golden-path HTTP test:
echo   1. Start PostgreSQL and run npm run migrate
echo   2. Enable/configure the explicit test fixtures described in docs\E2E_TESTING.md
echo   3. Start the API
echo   4. Run npm run test:integration
echo.
echo For the final untouched-fresh-DB QR + audit-chain proof:
echo   npm run verify:clean-runtime
echo This command creates and removes phoenix_test_fresh and does not repair existing audit history.
echo.
pause
exit /b 0

:failed
echo.
echo [FAIL] Meterix verification failed.
pause
exit /b 1

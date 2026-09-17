@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo.
echo ==========================================
echo   METERIX FULLSTACK V1.6 - LOCAL START
echo ==========================================
echo.

where node >nul 2>nul || (
  echo [ERROR] Node.js was not found. Install Node.js 20 or newer ^(22 recommended^).
  pause
  exit /b 1
)

if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  echo [SETUP] Created .env from .env.example.
)

echo [SETUP] Ensuring one-time initial-admin registration code exists...
node apps\api\scripts\ensure-admin-setup-code.mjs
if errorlevel 1 goto :failed

if not exist "node_modules\@nestjs\core\package.json" (
  echo [SETUP] Installing workspace dependencies...
  call npm install
  if errorlevel 1 goto :failed
)

echo [CHECK] Preparing local ports 4000 and 5173...
node scripts\reclaim-meterix-ports.mjs
if errorlevel 1 goto :failed

where docker >nul 2>nul
if not errorlevel 1 (
  echo [DATABASE] Starting PostgreSQL with Docker...
  docker compose -f infra\docker-compose.yml up -d postgres
  if errorlevel 1 goto :failed

  set DB_READY=0
  for /L %%I in (1,1,35) do (
    if "!DB_READY!"=="0" (
      docker compose -f infra\docker-compose.yml exec -T postgres pg_isready -U phoenix -d phoenix >nul 2>nul
      if not errorlevel 1 (
        set DB_READY=1
      ) else (
        timeout /t 1 /nobreak >nul
      )
    )
  )
  if "!DB_READY!"=="0" (
    echo [ERROR] PostgreSQL did not become ready in time.
    goto :failed
  )
) else (
  echo [DATABASE] Docker was not found. Checking PostgreSQL on port 5432...
  node -e "const net = require('net'); const s = net.createConnection(5432, '127.0.0.1'); s.on('connect', () => { s.end(); process.exit(0); }); s.on('error', () => process.exit(1));" >nul 2>nul
  if errorlevel 1 (
    echo [DATABASE] Starting embedded PostgreSQL on port 5432...
    start /b "" node scripts\embedded-postgres-runner.mjs
    timeout /t 4 /nobreak >nul
  )
)

echo [DATABASE] Applying application migrations...
call npm run migrate
if errorlevel 1 goto :failed

echo [CHECK] Running full TypeScript typecheck...
call npm run typecheck
if errorlevel 1 goto :failed

echo [CHECK] Running source/regulatory/integration verification...
call npm run verify:static
if errorlevel 1 goto :failed

echo.
echo [START] Frontend: http://127.0.0.1:5173
echo [START] API:      http://127.0.0.1:4000/api
echo [DOCS]  docs\FRONTEND_API_CONTRACT.md
echo.
echo For a fresh database, choose Department / Admin on the landing page and open Register admin.
echo Use PHOENIX_ADMIN_SETUP_CODE from .env. The form closes permanently after the first ADMIN is created.
echo The CLI bootstrap command remains available as an alternative: npm run bootstrap:admin
echo.

call npm run dev
exit /b %errorlevel%

:failed
echo.
echo [FAIL] Meterix startup stopped because a required command failed.
pause
exit /b 1

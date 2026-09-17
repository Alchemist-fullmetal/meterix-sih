@echo off
setlocal
cd /d "%~dp0"
echo Starting Phoenix Regulatory PostgreSQL...
docker compose up -d postgres
if errorlevel 1 goto :fail

echo Waiting for PostgreSQL...
:waitloop
docker compose exec -T postgres pg_isready -U phoenix_reg -d phoenix_regulatory >nul 2>&1
if errorlevel 1 (
  timeout /t 2 /nobreak >nul
  goto :waitloop
)

echo Loading schema and initial regulatory data...
type build_all.sql | docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U phoenix_reg -d phoenix_regulatory
if errorlevel 1 goto :fail

echo.
echo Running sample coverage query...
docker compose exec -T postgres psql -U phoenix_reg -d phoenix_regulatory -c "SELECT code,name,coverage_status,rule_pack_count,test_count FROM v_regulatory_coverage WHERE code IN ('NAWI','WATER_METERS','BEAM_SCALES') ORDER BY code;"
echo.
echo Phoenix Regulatory DB loaded successfully.
pause
exit /b 0

:fail
echo.
echo Phoenix Regulatory DB load FAILED.
pause
exit /b 1

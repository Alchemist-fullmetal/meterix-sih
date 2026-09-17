@echo off
setlocal
cd /d "%~dp0"
python tests\validate_source_data.py || exit /b 1
python tests\validate_v02_coverage.py || exit /b 1
python tests\static_sql_check.py || exit /b 1
echo.
echo Phoenix Regulatory DB v0.2 validation passed.
pause

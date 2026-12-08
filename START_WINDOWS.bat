@echo off
setlocal
cd /d "%~dp0"
echo The Finger Breakers - local gesture to voice
if exist .venv\Scripts\python.exe goto install
where py >nul 2>nul
if errorlevel 1 goto fallback
py -3.11 -m venv .venv
if exist .venv\Scripts\python.exe goto install
:fallback
python -m venv .venv
if not exist .venv\Scripts\python.exe goto fail
:install
.venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 goto fail
if not defined TFB_PORT set "TFB_PORT=8000"
echo.
echo Open http://127.0.0.1:%TFB_PORT% in Chrome or Edge.
echo Keep this window open. Ctrl+C stops the server.
echo If the port is occupied, stop the old SignBridge server first.
.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port %TFB_PORT%
pause
exit /b
:fail
echo Setup failed. Read the error above. Python 3.11 or newer is required.
pause

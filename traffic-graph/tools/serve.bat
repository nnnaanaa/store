@echo off
rem Double-click to start the trial web server (serve.ps1). Close this window to stop.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" %*
pause

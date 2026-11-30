@echo off
rem Starts the local game server, then opens Slip Angle in your browser once it is ready.
cd /d "%~dp0"
node serve.mjs 5173 --open
pause

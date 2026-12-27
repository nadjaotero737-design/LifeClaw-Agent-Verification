@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "NODE=node.exe"
if exist ".local\node26\node.exe" set "NODE=.local\node26\node.exe"
"%NODE%" -e "process.exit(Number(process.versions.node.split('.')[0])>=26?0:1)" >nul 2>nul
if errorlevel 1 (
  echo LifeClaw needs Windows x64 and Node.js 26 or newer. Install Node with npm from https://nodejs.org/ and retry.
  goto error
)
"%NODE%" LifeClaw.cjs agent
if errorlevel 1 goto error
exit /b 0
:error
if not "%LIFECLAW_NO_PAUSE%"=="1" pause
exit /b 1

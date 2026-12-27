@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -STA -Command "$ErrorActionPreference='Stop'; & ([scriptblock]::Create([IO.File]::ReadAllText((Join-Path $PWD 'tools\dsn-dialog.ps1'))))"
if errorlevel 1 pause

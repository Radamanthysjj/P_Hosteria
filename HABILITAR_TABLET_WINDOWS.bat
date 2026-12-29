@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0HABILITAR_TABLET_WINDOWS.ps1"
if errorlevel 1 echo Revisa el error mostrado arriba.
pause

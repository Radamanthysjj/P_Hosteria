@echo off
setlocal
cd /d "%~dp0"
if not exist "%~dp0INICIAR_WINDOWS.ps1" (
  echo ERROR: Falta INICIAR_WINDOWS.ps1. Extrae todos los archivos del ZIP.
  pause
  exit /b 1
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0INICIAR_WINDOWS.ps1" -CambiarRespaldos
set "HSL_RESULT=%ERRORLEVEL%"
if not "%HSL_RESULT%"=="0" echo El proceso finalizo con errores. Revisa el mensaje anterior.
pause
exit /b %HSL_RESULT%

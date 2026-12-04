@echo off
rem TAMO CREATOR - doble clic para instalar.
rem Abre el instalador (app\instalador\instalar.ps1) con PowerShell. -ExecutionPolicy Bypass vale solo
rem para esta ventana: no cambia la configuracion de tu equipo.
setlocal
title Instalar TAMO CREATOR
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "INSTALADOR=%~dp0app\instalador\instalar.ps1"
if not exist "%INSTALADOR%" goto falta
if not exist "%PS%" goto sinps
"%PS%" -NoProfile -ExecutionPolicy Bypass -File "%INSTALADOR%" %*
exit /b %ERRORLEVEL%

:falta
echo.
echo   No encuentro la carpeta "app" junto a este archivo.
echo.
echo   Si abriste el ZIP con doble clic, primero extraelo:
echo   clic derecho en el ZIP, "Extraer todo..." y abre este archivo
echo   desde la carpeta que se crea.
echo.
echo   Si clonaste el repositorio, arma el paquete con:  npm run empaquetar
echo.
pause
exit /b 1

:sinps
echo.
echo   No encuentro Windows PowerShell y el instalador lo necesita.
echo.
pause
exit /b 1

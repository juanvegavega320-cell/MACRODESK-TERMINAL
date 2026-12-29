@echo off
setlocal EnableExtensions DisableDelayedExpansion
title MacroDesk - todas las cuentas - solo copia local
set "src=%APPDATA%\MetaQuotes\Terminal\Common\Files\MacroDesk"
set "dest=%USERPROFILE%\MacroDeskMT5"
if not exist "%dest%\" mkdir "%dest%"
if not exist "%dest%\" goto error
echo Origen: "%src%"
echo Destino: "%dest%"
echo Copia solo los archivos MD_*.tsv del observador. Cierra esta ventana para parar.
echo Abriendo el panel. En MT5 Bridge elige Reanudar si ya recordaste la carpeta.
tasklist /FI "IMAGENAME eq terminal64.exe" /NH | findstr /I /C:"terminal64.exe" >nul
if not errorlevel 1 goto web
if exist "%ProgramFiles%\MetaTrader 5\terminal64.exe" (
  start "" "%ProgramFiles%\MetaTrader 5\terminal64.exe"
) else (
  echo Abre tu terminal MT5 habitual. No se encontro la ruta predeterminada.
)
:web
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "https://macrodeskterminal-fx.com/"
) else (
  start "" "https://macrodeskterminal-fx.com/"
)
:loop
if not exist "%src%\MD_*.tsv" echo Esperando al observador MT5...
for %%F in ("%src%\MD_*.tsv") do if exist "%%~fF" (
  set "filename=%%~nxF"
  call :sync
)
timeout /t 10 /nobreak >nul
goto loop
:sync
set "a=%src%\%filename%"
set "b=%dest%\%filename%"
if not exist "%b%" goto copy
fc /b "%a%" "%b%" >nul 2>&1
if not errorlevel 1 exit /b 0
:copy
copy /y /b "%a%" "%b%.tmp" >nul 2>&1
if errorlevel 1 goto retry
findstr /b /c:"MD1" "%b%.tmp" >nul
if errorlevel 1 goto retry
findstr /b /c:"END" "%b%.tmp" >nul
if errorlevel 1 goto retry
move /y "%b%.tmp" "%b%" >nul 2>&1
if errorlevel 1 goto retry
echo %time% Actualizada "%filename%"
exit /b 0
:retry
echo Archivo ocupado o incompleto. Reintento en 10 segundos.
exit /b 1
:error
echo No se pudo crear la carpeta de destino.
pause
exit /b 1

@echo off
rem Removes everything Install ErgoPets added, for the current Windows user.
setlocal DisableDelayedExpansion
title Uninstall ErgoPets
set "ID=3b012583-5c30-4670-9500-312f30e0e593"
set "OFFICE=HKCU\Software\Microsoft\Office\16.0\WEF\Developer"
set "APPS=HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\ErgoPets"
set "DIR=%LOCALAPPDATA%\Ergoswift\ErgoPets"
set "SYS=%SystemRoot%\System32"
setlocal EnableDelayedExpansion

"!SYS!\tasklist.exe" /FI "IMAGENAME eq EXCEL.EXE" /NH 2>nul | "!SYS!\find.exe" /I "EXCEL.EXE" >nul
if not errorlevel 1 (
  echo Please close Excel, then uninstall again.
  echo.
  pause
  exit /b 1
)

cd /d "!SystemRoot!"
"!SYS!\reg.exe" delete "!OFFICE!" /v "!ID!" /f >nul 2>&1
"!SYS!\reg.exe" delete "!APPS!" /f >nul 2>&1
"!SYS!\reg.exe" query "!OFFICE!" /v "!ID!" >nul 2>&1
if not errorlevel 1 (
  echo Windows would not let ErgoPets be removed. Please tell us.
  echo.
  pause
  exit /b 1
)
rem One block ending in a plain exit, because this file may be inside the folder it deletes.
(
  if exist "!DIR!\" rmdir /s /q "!DIR!"
  echo ErgoPets is removed.
  echo.
  pause
  exit 0
)

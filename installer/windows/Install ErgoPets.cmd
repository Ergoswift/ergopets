@echo off
rem Adds ErgoPets to Excel for the current Windows user. No admin rights, nothing downloaded.
rem  1. Copies manifest.xml and the uninstaller to %LOCALAPPDATA%\Ergoswift\ErgoPets
rem  2. Tells Excel where that manifest is (one registry value)
rem  3. Lists ErgoPets in Windows Settings, Apps, so it can be uninstalled there
setlocal DisableDelayedExpansion
title Install ErgoPets
set "ID=3b012583-5c30-4670-9500-312f30e0e593"
set "OFFICE=HKCU\Software\Microsoft\Office\16.0\WEF\Developer"
set "APPS=HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\ErgoPets"
set "DIR=%LOCALAPPDATA%\Ergoswift\ErgoPets"
set "FROM=%~dp0"
set "SYS=%SystemRoot%\System32"
setlocal EnableDelayedExpansion

"!SYS!\findstr.exe" /C:"!ID!" "!FROM!manifest.xml" >nul 2>&1
if errorlevel 1 (
  echo Some files are missing. Right-click the ErgoPets zip, choose Extract All,
  echo then open Install ErgoPets from the new folder.
  goto failed
)
"!SYS!\tasklist.exe" /FI "IMAGENAME eq EXCEL.EXE" /NH 2>nul | "!SYS!\find.exe" /I "EXCEL.EXE" >nul
if not errorlevel 1 (
  echo Please close Excel, then open this file again.
  goto failed
)

if not exist "!DIR!\" mkdir "!DIR!"
copy /Y "!FROM!manifest.xml" "!DIR!\manifest.xml" >nul || goto problem
copy /Y "!FROM!Uninstall ErgoPets.cmd" "!DIR!\Uninstall ErgoPets.cmd" >nul || goto problem
"!SYS!\reg.exe" add "!APPS!" /v DisplayName /t REG_SZ /d "ErgoPets for Excel" /f >nul || goto problem
"!SYS!\reg.exe" add "!APPS!" /v Publisher /t REG_SZ /d "Ergoswift" /f >nul || goto problem
"!SYS!\reg.exe" add "!APPS!" /v UninstallString /t REG_SZ /d "\"!DIR!\Uninstall ErgoPets.cmd\"" /f >nul || goto problem
"!SYS!\reg.exe" add "!APPS!" /v NoModify /t REG_DWORD /d 1 /f >nul || goto problem
"!SYS!\reg.exe" add "!APPS!" /v NoRepair /t REG_DWORD /d 1 /f >nul || goto problem
"!SYS!\reg.exe" add "!OFFICE!" /v "!ID!" /t REG_SZ /d "!DIR!\manifest.xml" /f >nul || goto problem

echo ErgoPets is installed. Open Excel and choose Pet yard on the Home tab.
echo.
pause
exit /b 0

:problem
echo Something went wrong, so ErgoPets may not be installed.
echo Please tell us what the lines above say.
:failed
echo.
pause
exit /b 1

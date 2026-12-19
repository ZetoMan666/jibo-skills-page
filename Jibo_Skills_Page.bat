@echo off
:: Jibo Skills page upgrade, for Windows 10 and 11. Double-click it, or run: Jibo_Skills_Page.bat <robot ip> [check|apply|undo]
setlocal
set "RC=1"
cd /d "%~dp0"
where ssh >nul 2>nul
if errorlevel 1 (
  echo The Windows "OpenSSH Client" is missing. Add it in Settings, System, Optional features.
  goto end
)
if not exist jibo-skills-page.tar.gz (
  echo jibo-skills-page.tar.gz is missing. Unzip the whole folder first, then run this file again.
  goto end
)
set "JIP=%~1"
set "JCMD=%~2"
if "%JIP%"=="" set /p "JIP=Jibo's IP address: "
if "%JIP%"=="" goto end
if not "%JCMD%"=="" goto run
if not "%~1"=="" set "JCMD=check"
if not "%JCMD%"=="" goto run
echo.
echo   check = look only, changes nothing
echo   apply = install the new Skills page
echo   undo  = put the original page back
echo.
set "JCMD=check"
set /p "JCMD=Type check, apply or undo [check]: "
:run
if /i "%JCMD%"=="check" set "JCMD=check" & goto go
if /i "%JCMD%"=="apply" set "JCMD=apply" & goto go
if /i "%JCMD%"=="undo" set "JCMD=undo" & goto go
echo Unknown command: %JCMD%
goto end
:go
echo.
echo Connecting to %JIP%. Type the robot's root password when asked (nothing shows while you type).
set "D=/tmp/jibo-skills-page"
ssh root@%JIP% "rm -rf %D%; mkdir %D% && gzip -dc | tar xf - -C %D% && sh %D%/install.sh %JCMD%; R=$?; rm -rf %D%; exit $R" < jibo-skills-page.tar.gz
set "RC=%errorlevel%"
:end
echo.
if "%~1"=="" pause
exit /b %RC%

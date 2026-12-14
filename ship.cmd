@echo off
rem LANTERNFALL - test, build, commit and push to GitHub.
rem Usage: ship "what changed"
rem Everything printed is also saved to ship-log.txt next to this file, so a failure can be read afterwards.
cd /d "%~dp0"
if exist ship-log.txt del ship-log.txt
echo Installing...
call npm install --no-audit --no-fund > ship-log.txt 2>&1
set RC=%errorlevel%
type ship-log.txt
if not "%RC%"=="0" goto :fail
echo Running the tests...
call npm run check > ship-log.txt 2>&1
set RC=%errorlevel%
type ship-log.txt
if not "%RC%"=="0" (
  echo.
  echo Tests failed, so nothing was committed or pushed. The text above is in ship-log.txt.
  pause
  exit /b 1
)
echo Building...
call npm run build > ship-log.txt 2>&1
set RC=%errorlevel%
type ship-log.txt
if not "%RC%"=="0" goto :fail
set MSG=%~1
if "%MSG%"=="" set MSG=Checkpoint %DATE%
git add -A > ship-log.txt 2>&1
git commit -m "%MSG%" >> ship-log.txt 2>&1
set RC=%errorlevel%
type ship-log.txt
if not "%RC%"=="0" goto :fail
git remote get-url origin >nul 2>&1
if errorlevel 1 (
  echo.
  echo Committed on this PC. There is no GitHub address set up yet, so nothing was pushed.
  echo Make an empty PRIVATE repository on github.com, then run:
  echo   git remote add origin https://github.com/YOUR-NAME/eden.git
  echo   ship
  pause
  exit /b 0
)
git push -u origin HEAD > ship-log.txt 2>&1
set RC=%errorlevel%
type ship-log.txt
if not "%RC%"=="0" goto :fail
echo.
echo Pushed. On another PC: git clone the repository, then double-click play.cmd
pause
exit /b 0
:fail
echo.
echo Something went wrong. The text above is saved in ship-log.txt next to ship.cmd.
echo Tell Claude it failed and I will read it from there.
pause
exit /b 1

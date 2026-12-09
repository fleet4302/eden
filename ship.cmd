@echo off
rem LANTERNFALL - test, build, commit and push to GitHub.
rem Usage: ship "what changed"
cd /d "%~dp0"
call npm install --no-audit --no-fund || goto :fail
echo Running the tests...
call npm run check || (echo. & echo Tests failed, so nothing was committed or pushed. & pause & exit /b 1)
echo Building...
call npm run build || goto :fail
set MSG=%~1
if "%MSG%"=="" set MSG=Checkpoint %DATE%
git add -A
git commit -m "%MSG%"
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
git push -u origin HEAD || goto :fail
echo.
echo Pushed. On another PC: git clone the repository, then double-click play.cmd
pause
exit /b 0
:fail
echo.
echo Something went wrong. Copy the text above and send it to Claude.
pause
exit /b 1

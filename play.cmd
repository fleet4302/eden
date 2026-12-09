@echo off
rem LANTERNFALL - build the game and play it. Double-click this file.
cd /d "%~dp0"
where npm >nul 2>&1 || (echo Node.js is not installed. Get it from https://nodejs.org ^(version 20 or newer^) and run this again. & pause & exit /b 1)
rem Always check: a new version of the game may need new packages. Quick when nothing changed.
echo Checking packages...
call npm install --no-audit --no-fund || goto :fail
echo Building the game...
call npm run build || goto :fail
echo.
echo The game opens in your browser. Other devices on your wifi can use the "Network" address below.
echo Close this window to stop the game.
call npx vite preview --host --open
exit /b 0
:fail
echo.
echo Something went wrong. Copy the text above and send it to Claude.
pause
exit /b 1

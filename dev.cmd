@echo off
rem LANTERNFALL - developer mode: debug panel, V to fly on a PC, double-tap Jump to fly on a phone.
cd /d "%~dp0"
call npm install --no-audit --no-fund || (pause & exit /b 1)
echo.
echo PC: open the "Local" address. Phone on the same wifi: type the "Network" address, starting with http://
echo Add ?debug=1 to the address on a phone to show the debug panel.
call npx vite --host

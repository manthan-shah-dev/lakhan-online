@echo off
cd /d "%~dp0"
if not exist node_modules call npm install || goto failed
node scripts\setup.mjs || goto failed
call npm run build || goto failed
start "" cmd /c "timeout /t 3 >nul & start http://localhost:8888"
node server.mjs
:failed
pause

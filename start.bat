@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js غير مثبت على الجهاز — سيتم فتح التطبيق مباشرة في المتصفح.
  start "" "index.html"
  exit /b 0
)
start "" "http://localhost:4173/"
node server.js
pause

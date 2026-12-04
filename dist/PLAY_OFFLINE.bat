@echo off
title Tribunal of Ashes - Offline Launcher
setlocal
set "GAME_FILE=%~dp0Tribunal-of-Ashes-Offline.html"
if not exist "%GAME_FILE%" (
  echo File Tribunal-of-Ashes-Offline.html tidak ditemukan di folder ini!
  pause
  exit /b 1
)
set "GAME_URL=file:///%GAME_FILE:\=/%"

REM 1. Coba buka sebagai jendela aplikasi mandiri via Microsoft Edge (bawaan Windows 10/11)
where msedge >nul 2>&1
if %errorlevel%==0 (
  start "" msedge --app="%GAME_URL%" --window-size=1360,820
  exit /b 0
)
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app="%GAME_URL%" --window-size=1360,820
  exit /b 0
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app="%GAME_URL%" --window-size=1360,820
  exit /b 0
)

REM 2. Coba Google Chrome mode aplikasi mandiri
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app="%GAME_URL%" --window-size=1360,820
  exit /b 0
)
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --app="%GAME_URL%" --window-size=1360,820
  exit /b 0
)

REM 3. Fallback: buka di browser default Windows (tetap 100% offline)
start "" "%GAME_FILE%"
exit /b 0

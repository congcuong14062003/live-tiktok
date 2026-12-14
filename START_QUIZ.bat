@echo off
chcp 65001 >nul
cd /d "%~dp0"
title AI Moi Ngay - Quiz LIVE 8094
set "PORT=8094"
echo.
echo Trang dieu khien: http://127.0.0.1:8094/admin.html
echo Man hinh live:   http://127.0.0.1:8094/live.html
echo Dung Ctrl+C de tat server nay.
echo.
call "%~dp0RUN_QUIZ_NODE.bat" server.js
pause

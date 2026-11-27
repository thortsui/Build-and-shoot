@echo off
chcp 65001 >nul
rem 啟動網頁版伺服器。同一個 Wi-Fi 的手機/電腦打開視窗裡顯示的網址就能玩。關掉這個視窗＝停止伺服器。
cd /d "%~dp0Web"
if not exist node_modules call npm install
node server\index.js
pause

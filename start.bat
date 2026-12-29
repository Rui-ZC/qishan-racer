@echo off
chcp 936 >nul
title 旗山逐风 · QISHAN DRIFT
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未找到 Node.js。请先安装 Node.js 18 或更高版本：https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [首次运行] 正在安装依赖，可能需要几分钟...
  call npm install
  if errorlevel 1 (
    echo [错误] 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

netstat -ano | findstr /C:":8787 " | findstr /C:"LISTENING" >nul
if errorlevel 1 (
  echo [1/2] 启动局域网房间服务（端口 8787）...
  start "旗山逐风 · 局域网服务" cmd /k "node server/lan.mjs"
) else (
  echo [1/2] 局域网房间服务已在运行（8787）。
)

netstat -ano | findstr /C:":5178 " | findstr /C:"LISTENING" >nul
if errorlevel 1 (
  echo [2/2] 启动游戏页面（端口 5178）...
  start "旗山逐风 · 开发服务器" cmd /k "npm run dev"
) else (
  echo [2/2] 游戏页面已在运行（5178）。
)

ping -n 4 127.0.0.1 >nul
start "" "http://localhost:5178/"
echo.
echo 已启动：http://localhost:5178/
echo 同一 Wi-Fi 下的设备可用 本机IP:5178 联机（房间内可见局域网说明）。
echo 关闭对应命令行窗口即可停止服务；部署云端请运行 deploy.bat。
ping -n 3 127.0.0.1 >nul
exit /b 0
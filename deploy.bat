@echo off
chcp 936 >nul
title 旗山逐风 · 部署工具
cd /d "%~dp0"

set MODE=%1
if "%MODE%"=="" set MODE=worker

if /i "%MODE%"=="help" goto usage
if /i "%MODE%"=="login" goto do_login
if /i "%MODE%"=="check" goto do_check
if /i "%MODE%"=="worker" goto do_worker
if /i "%MODE%"=="pages" goto do_pages
if /i "%MODE%"=="all" goto do_worker
goto usage

:usage
echo.
echo 旗山逐风 · 部署脚本
echo.
echo 用法：deploy.bat [模式]
echo.
echo   worker   构建前端并部署 Cloudflare Worker，然后做线上健康检查（默认）
echo   login    登录 Cloudflare（凭证过期或首次部署时使用）
echo   check    只做线上健康检查，不执行任何部署
echo   pages    构建前端并部署到 Cloudflare Pages（项目名 qishan-racer）
echo   all      先部署 Worker，再部署前端到 Pages
echo   help     显示本帮助
echo.
echo 说明：
echo   Worker 承载房间与排行榜接口，域名 ranking.racer.828696.xyz
echo   Pages 承载游戏静态页面，首次部署时 wrangler 会询问是否创建项目
echo.
pause
exit /b 0

:ensure_env
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未找到 Node.js。请先安装 Node.js 18 或更高版本：https://nodejs.org/
  exit /b 1
)
if not exist "node_modules" (
  echo [准备] 首次运行，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo [错误] 依赖安装失败，请检查网络后重试。
    exit /b 1
  )
)
exit /b 0

:do_check
echo.
echo 线上健康检查（只读）：
call :health
pause
exit /b 0

:do_login
call :ensure_env
if errorlevel 1 goto env_fail
echo.
echo 即将打开浏览器完成 Cloudflare 授权，请在页面中确认。
echo.
call npx wrangler login
if errorlevel 1 goto login_fail
echo.
echo [完成] Cloudflare 登录成功。
pause
exit /b 0

:login_fail
echo.
echo [失败] Cloudflare 登录未完成。
pause
exit /b 1

:do_worker
call :ensure_env
if errorlevel 1 goto env_fail

echo.
echo [1/3] 构建前端（TypeScript 类型检查 + dist）...
call npm run build
if errorlevel 1 goto build_fail

echo.
echo [2/3] 部署 Worker 到 Cloudflare...
call npx wrangler deploy --config worker/wrangler.toml
if errorlevel 1 goto deploy_auth

echo.
echo [3/3] 线上健康检查...
call :health
if /i "%MODE%"=="all" goto do_pages
echo.
echo [完成] Worker 已部署：https://ranking.racer.828696.xyz
pause
exit /b 0

:deploy_auth
echo.
echo [失败] Worker 部署未成功。
echo        常见原因：未登录 Cloudflare、OAuth 凭证已过期、当前账号无该 Worker 权限。
echo.
set /p DOLOGIN=现在打开浏览器登录 Cloudflare 并重试？(Y/N):
if /i not "%DOLOGIN%"=="Y" goto deploy_fail
echo.
call npx wrangler login
if errorlevel 1 goto deploy_fail
echo.
echo 重新部署...
call npx wrangler deploy --config worker/wrangler.toml
if errorlevel 1 goto deploy_fail
echo.
echo [3/3] 线上健康检查...
call :health
if /i "%MODE%"=="all" goto do_pages
echo.
echo [完成] Worker 已部署：https://ranking.racer.828696.xyz
pause
exit /b 0

:deploy_fail
echo.
echo [失败] 仍未部署成功，请查看上方 wrangler 输出。
echo        如果提示域名未绑定，请在 Cloudflare 控制台执行：
echo        Workers 和 Pages - qishan-racer - 设置 - 域和路由 - 添加自定义域
echo        ranking.racer.828696.xyz
pause
exit /b 1

:build_fail
echo.
echo [失败] 前端构建失败，请先修复上方 TypeScript / Vite 报错。
pause
exit /b 1

:env_fail
pause
exit /b 1

:do_pages
call :ensure_env
if errorlevel 1 goto env_fail

echo.
echo [1/2] 构建前端（TypeScript 类型检查 + dist）...
call npm run build
if errorlevel 1 goto build_fail

echo.
echo [2/2] 部署前端到 Cloudflare Pages（项目 qishan-racer）...
echo        首次部署时如提示创建项目，选择 Yes 即可。
call npx wrangler pages deploy dist --project-name qishan-racer --commit-dirty=true
if errorlevel 1 goto pages_fail
echo.
echo [完成] 前端已部署到 Cloudflare Pages，访问上方输出中的 URL。
pause
exit /b 0

:pages_fail
echo.
echo [失败] Pages 部署未成功，请查看上方 wrangler 输出。
echo        首次使用可先执行：npx wrangler pages project create qishan-racer
pause
exit /b 1

:health
set HEALTH=000
set SCORES=000
for /f %%C in ('powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 25 -Uri 'https://ranking.racer.828696.xyz/health').StatusCode } catch { 0 }"') do set HEALTH=%%C
for /f %%C in ('powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 25 -Uri 'https://ranking.racer.828696.xyz/api/scores?map=fjnu^&car=gt').StatusCode } catch { try { [int]$_.Exception.Response.StatusCode } catch { 0 } }"') do set SCORES=%%C
echo   /health      : %HEALTH%
echo   /api/scores  : %SCORES%
if not "%HEALTH%"=="200" goto health_bad
if not "%SCORES%"=="200" goto health_bad
echo   [OK] 线上服务正常：房间与排行榜接口均可用。
exit /b 0
:health_bad
echo   [注意] 健康检查未全部通过。
echo          1. 确认 ranking.racer.828696.xyz 已绑定到 Worker qishan-racer；
echo          2. 若域名已绑定，等待 1-2 分钟 DNS 生效后重试；
echo          3. /api/scores 404 说明线上仍是旧版本，重新执行 deploy.bat worker。
exit /b 0
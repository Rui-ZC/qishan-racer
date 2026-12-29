# 旗山逐风 · QISHAN DRIFT

[![CI](https://github.com/Rui-ZC/qishan-racer/actions/workflows/ci.yml/badge.svg)](https://github.com/Rui-ZC/qishan-racer/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-2f855a.svg)](LICENSE)

基于真实校园数据重建的 3D 赛车游戏：福建师范大学旗山校区 + 协和学院（河西）校内 3.6 km 环线，单圈经星槎桥与学府桥两次跨过溪源江。支持单人计时赛、局域网房间联机、在线房间联机与云端排行榜。

项目主页：[Rui-ZC/qishan-racer](https://github.com/Rui-ZC/qishan-racer)

在线演示：[GitHub Pages Demo](https://rui-zc.github.io/qishan-racer/)

![首页](docs/screenshots/01-home.png)

| 赛道俯视 | 夜间比赛 |
| --- | --- |
| ![](docs/screenshots/07-aerial.png) | ![](docs/screenshots/08-race-night.png) |

## 快速开始

Windows 下双击根目录的 `start.bat` 即可：自动检查 Node.js、首次运行自动 `npm install`、启动局域网房间服务（8787）和游戏页面（5178），并打开浏览器。端口已被占用时不会重复起服务，直接复用已运行的实例。

手动方式：

```bash
npm install
npm run lan     # 终端 1：局域网房间服务 http://0.0.0.0:8787
npm run dev     # 终端 2：游戏页面 http://localhost:5178
```

生产构建与预览：

```bash
npm run build     # 类型检查 + 输出到 dist/
npm run preview   # http://localhost:4173 （已配置 /api/lan 代理）
```

## GitHub Actions

每次推送到 `main` 和每个面向 `main` 的 Pull Request 都会运行类型检查、Vite 构建和车辆物理回归测试。推送到 `main` 还会自动构建并发布 GitHub Pages Demo。Cloudflare Pages 工作流保留为手动部署，需要在仓库 Actions secrets 中配置 `CLOUDFLARE_API_TOKEN` 和 `CLOUDFLARE_ACCOUNT_ID`。

## 操作

| 按键 | 功能 |
| --- | --- |
| `W / ↑` | 油门 |
| `S / ↓` | 刹车 / 倒车 |
| `A D / ← →` | 转向（速度越快锁角越小，避免高速点头） |
| `空格` | 手刹漂移 |
| `Shift` | 氮气 |
| `C` | 视角：追尾 → 引擎盖 → 远景 |
| `R` | 复位到赛道 |
| `M` | 静音 |
| `Esc` | 暂停 |

## 功能

- **三条赛道**：旗山 · 协和校内环线（白天 16:06）、旗山 · 夜间环线（21:36）、旗山 · 反向环线（逆时针，先过学府桥）。
- **校园复原**：建筑、道路、广场、水域与运动场来自 CityEngine 3WS，赛道参考 OSM 中心线，并用开源道路横断面调整路宽。校园导览可切换旗山与河西地标、旋转缩放和调整昼夜。图源与数据范围见 `docs/ASSET_AUDIT.md`。
- **三台车辆**：逐风 GT（GT 跑车）、溪源 RS（WRC 拉力）、玑衡 EV（纯电超跑）采用独立车模与操控参数。轮胎侧偏、手刹、刹车、倒车与碰撞通过固定步长的车辆模型计算。
- **AI 对手**：纯追踪（pure pursuit）纵向速度规划，按难度分档；联机时真人优先占位，不足的席位由 AI 补齐。
- **局域网联机**：同一 Wi-Fi 下创建/加入房间，房主发车，远端玩家以半透明幽灵车实时同步。
- **在线联机 + 排行榜**：Cloudflare Worker + Durable Objects（房间目录、房间 Hub、排行榜），断线时排行榜自动回退到本地 localStorage。
- **昼夜与画质**：时间滑块驱动天空、太阳、雾、路灯与车灯；三档画质（极致 / 均衡 / 流畅）。

## 截图

| | |
| --- | --- |
| ![](docs/screenshots/02-map-select.png) | ![](docs/screenshots/04-garage.png) |
| ![](docs/screenshots/06-race-day.png) | ![](docs/screenshots/09-results.png) |
| ![](docs/screenshots/10-ranking.png) | ![](docs/screenshots/11-lan-room.png) |

## 目录

```
start.bat               本地一键启动（依赖 + 局域网服务 + 页面）
deploy.bat              云端部署（Worker / Pages / 健康检查）
src/
  game/      scene.ts（渲染/建筑/水面/灯光） engine.ts（比赛循环/HUD/发车）
             car.ts（物理） carMesh.ts（程序化车模） track.ts ai.ts audio.ts
  screens/   Home Garage MapSelect Room RaceScreen Results Ranking Settings
  net/       client.ts（LAN/在线房间） scores.ts（排行榜） types.ts
  data/      track.json campus.json satellite.json cars.ts maps.ts
server/lan.mjs          局域网房间服务（HTTP /rooms + WebSocket /ws）
worker/                 Cloudflare Worker（RoomDirectory / RoomHub / Leaderboard）
tools/                  离线数据烘焙脚本（Python）
docs/                   交接文档与截图
docs/ASSET_AUDIT.md     校园 3D 资产、参考图与安全审计
public/maps/campus/     卫星底图
```

## 部署云端

双击或运行根目录的 `deploy.bat`：

| 命令 | 作用 |
| --- | --- |
| `deploy.bat` | 构建前端 → 部署 Worker → 线上健康检查（默认） |
| `deploy.bat login` | 打开浏览器完成 Cloudflare 授权 |
| `deploy.bat check` | 只检查 `ranking.racer.828696.xyz` 的 `/health` 与 `/api/scores` |
| `deploy.bat pages` | 构建并部署前端到 Cloudflare Pages（项目 `qishan-racer`） |
| `deploy.bat all` | 部署 Worker + 前端 Pages |

等价的手动命令：

```bash
npx wrangler login
npm run worker:deploy      # 构建并部署 worker/
```

部署后把 `ranking.racer.828696.xyz` 绑定到该 Worker。前端默认使用该域名，也可用 `VITE_ONLINE_URL` 覆盖。

> 注意：线上现版本早于 `/api/scores` 接口，`deploy.bat check` 会显示 404；登录 Cloudflare 后重新执行 `deploy.bat` 即可补齐。详见 `docs/HANDOVER.md`。

## 数据与素材来源

- 校园建筑轮廓与高度：GitHub `GISerDaiShaoqing/3dmodelFJNU`（SHP 实测数据，MIT License，见 `data/refs-fjnu/LICENSE`）。
- 道路中心线 / 桥位：OpenStreetMap（ODbL）。
- 卫星底图：Esri World Imagery（z18 瓦片，仅离线烘焙后作为游戏贴图使用）。
- 引擎音效：WebAudio 实时合成（随转速、油门、速度、侧滑变化），不依赖外部音频文件。
- 车模、天空和地面纹理授权见 `docs/ASSET_AUDIT.md` 与 `public/models/CREDITS.txt`。

## 验证

实机验证使用系统 Edge + 真实 GPU（Intel D3D11，16× 各向异性）跑通：首页 → 地图 → 车库 → 设置 → 发车 → 冲线结算 → 排行榜；局域网用两个独立浏览器上下文完成建房、加入、准备、发车全流程。验证截图见 `docs/screenshots/`。

## 许可

源码使用 MIT License。校园 GIS 数据、校园原始模型、车辆模型、纹理和参考照片遵循各自来源的授权，详见 `docs/ASSET_AUDIT.md`、`data/refs-fjnu/LICENSE` 和 `public/models/CREDITS.txt`。

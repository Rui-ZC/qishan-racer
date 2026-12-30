# 旗山逐风 · 复现与交接文档

> 项目路径：`F:\Program\StarProgram\RacerCN`
> 版本：2.1.0（2026-12-30）
> 本文档面向接手开发的工程师，包含运行方式、数据管线、核心实现、联机协议、云端部署、验证记录与已知限制。

---

## 0. 2026-12-30 场景品质优化记录

本次优化针对校园导览与比赛场景中的建筑立面单调、建筑边缘生硬、远景环境层次不足等问题完成。

| 文件 | 变更 |
| --- | --- |
| `src/game/scene.ts` | 建筑挤出体增加倒角与曲线分段，减少纸片感；为非真实建筑轮廓增加统一的立面窗带、楼层分隔线、入口色带、屋顶设备、基座和简化绿化花池；细节按材质合并，避免每个窗格单独产生 draw call。 |
| `src/game/campusAssets.ts` | 对真实校园 GLB 建筑材质按玻璃、墙面、屋顶等材质名进行粗糙度、金属度、环境反射和颜色校正，夜间发光仍由 `RaceScene.applyNight()` 统一驱动。 |
| `docs/HANDOVER.md` | 增加本次场景优化说明、验证命令与交接注意事项。 |

实现约束如下。

- `REAL_FOOTPRINTS` 中的真实建筑仍由 `public/maps/campus/buildings.glb` 提供，避免程序化占位体覆盖测绘模型。
- 赛道穿过的建筑轮廓继续只参与视觉显示，不新增碰撞体，避免改变现有驾驶路线。
- 建筑细节只对程序化建筑生成，并在单栋建筑内部按材质合并几何体，兼顾近景细节和远景性能。
- 真实 GLB 异步加载完成后仍会移除对应占位体并挂载校园地标组，加载失败时保留原有程序化建筑路径。

验证记录如下。

```bash
npm run build
```

2026-12-30 验证通过，`tsc --noEmit` 与 `vite build` 均成功，产物输出到 `dist/`。

接手时优先检查 `src/game/scene.ts` 的 `buildBuildings()`。如果需要继续提升建筑真实感，可在 `src/game/landmarks.ts` 增加具体地标的专属构件，避免把特殊建筑规则塞进通用建筑生成器。

---

## 1. 技术栈与总体结构

| 层 | 选型 |
| --- | --- |
| 前端框架 | React 18 + TypeScript（strict）+ Vite 5 |
| 3D 渲染 | Three.js 0.170（WebGL2） |
| 后期 | EffectComposer + UnrealBloom + ACESFilmicToneMapping + PMREM 环境光 |
| 物理 | 自研街机物理（无第三方物理引擎），固定步长积分 |
| AI | pure pursuit 转向 + 曲率限速 + 难度分档 |
| 局域网 | Node `ws`（`server/lan.mjs`，端口 8787），HTTP `/rooms` + WebSocket `/ws` |
| 在线 | Cloudflare Worker + Durable Objects（`worker/src/index.ts`） |
| 持久化 | localStorage（设置、最佳成绩）+ Worker Durable Storage（在线榜、房间） |

前端是单页应用，屏幕切换由 `src/App.tsx` 的 `screen` 状态驱动：

```
home → maps / garage / settings / ranking / room → race → results
```

比赛画面（`RaceScreen`）创建 `Race`（`src/game/engine.ts`），后者组合 `SceneRig`（渲染）、`Track`（赛道采样）、`CarPhysics`（物理）、`AIDriver`、`AudioEngine`，并用 rAF 循环推进。

---

## 2. 快速运行

### 2.1 一键启动

双击 `start.bat`：

1. 检查 Node.js；
2. `node_modules` 不存在时自动 `npm install`；
3. 新窗口运行 `node server/lan.mjs`（局域网房间服务，8787）；
4. 新窗口运行 `npm run dev`（Vite，5178）；
5. 5 秒后打开 `http://localhost:5178/`。

脚本会先用 `netstat` 检查 8787 / 5178：端口已在监听时跳过对应启动步骤，因此重复双击不会起两份服务。

### 2.2 手动运行

```bash
npm install
npm run lan        # 终端 1
npm run dev        # 终端 2 → http://localhost:5178
```

同一 Wi-Fi 下的其他设备访问 `http://<本机局域网IP>:5178/`，在「联机房间」→「局域网」中即可创建/加入。

### 2.3 构建与预览

```bash
npm run build      # tsc --noEmit && vite build → dist/
npm run preview    # http://localhost:4173，含 /api/lan 代理
```

`vite.config.ts` 为 dev 与 preview 都配置了同一份 `/api/lan` 代理（去掉前缀后转发到 `127.0.0.1:8787`）。

---

## 3. 坐标系统与数据管线（可完整复现）

### 3.1 世界坐标

- 采用 Web Mercator z18 像素坐标，换算为米：`metersPerPixel = 0.5365837536556286`。
- 原点取卫星瓦片拼图的像素中心。
- `+x` 向东，`+z` 向南，`y` 向上。
- 卫星范围：lon 119.19342–119.21677，lat 26.01853–26.04445，瓦片覆盖 4352×5376 px。
- 地面尺寸：`GROUND_W = 4352 × 0.5365837536556286 ≈ 2335.2 m`，`GROUND_H ≈ 2884.7 m`。

换算函数（Python 烘焙脚本与 TS 运行时一致）：

```python
x = (lon + 180) / 360 * (256 * 2**18)
y = (1 - ln(tan(lat) + sec(lat)) / π) / 2 * (256 * 2**18)
wx = (x - originX) * MPP
wz = (y - originY) * MPP
```

### 3.2 数据来源与产物

| 数据 | 来源 | 烘焙脚本 | 产物 |
| --- | --- | --- | --- |
| 卫星底图 | Esri World Imagery z18 瓦片 | `tools/fetch_tiles.py` | `public/maps/campus/satellite_z18.jpg`（4352×5376）→ 缩小为 `satellite.jpg`（3072×3794，约 0.76 m/texel） |
| 建筑轮廓/高度 | `GISerDaiShaoqing/3dmodelFJNU` 的 SHP（CGCS2000） | `tools/build_campus.py`（pyproj 投影） | `src/data/campus.json`：161 栋建筑、22 段水面、377 块草地、51 个运动场、99 条道路 |
| 道路中心线 | OSM XML（`data/osm.xml`） | `tools/parse_osm.py` | `data/osm.json` |
| 赛道中心线 | OSM 可行驶道路 + Dijkstra + 桥面约束 | `tools/build_track2.py` | `src/data/track.json` |
| 坐标元数据 | 手工记录瓦片范围 | — | `src/data/satellite.json` |

重烘焙顺序：

```bash
python tools/fetch_tiles.py           # 需要 Pillow + 外网
# 如需重新生成 satellite.json，先确认瓦片 x0/y0/x1/y1 与 pxW/pxH
python tools/build_campus.py          # 需要 pyshp + pyproj
python tools/build_track2.py          # 需要 data/osm.xml
```

### 3.3 赛道

- 718 个采样点，闭环 3591 m，路宽 15 m，默认 3 圈。
- 发车点 `[-274.2, 475.2]`（协和体育场北侧）。
- 走向按要求：协和出发沿江路北上（由西向东、由北向南的整体环线），经 **星槎桥**（`-241.1, 428.6`）跨溪源江进入旗山校区，沿溪源路贴水而行，转明德路穿过西区与北区，再由仓山大道纵贯图书馆、行政楼与南区，最后由 **学府桥**（`-81.0, 935.4`）回到协和。
- 反向环线由 `src/data/maps.ts` 中 `reverseTrack` 将同一条环线整体反转，导航与刹车点随之重排。
- 桥面高程、护栏、灯带在 `scene.ts` 的 `buildTrackMesh()` 中按 `bridges` 元数据单独处理。

### 3.4 场景组成（`src/game/scene.ts`）

- 地面：`MeshBasicMaterial` 无光照贴图，通过颜色 tint 做昼夜（避免 ACES 把卫星图压灰）。
- 建筑：`ExtrudeGeometry` 拉伸 SHP 轮廓；四个立面材质变体共用程序化窗格纹理；ExtrudeGeometry 侧面 UV 以米为单位，纹理 repeat 设为 `1/26 × 1/24`（约 3.2 m 开间、3 m 层高），避免远处出现高频噪点。
- 水面：22 段多边形，`MeshStandardMaterial` 低粗糙度 + 环境反射，夜间压暗。
- 植被：InstancedMesh 树木；路灯 InstancedMesh + 夜间叠加发光面片（`lampGlowMat`）。
- 天空：自定义 shader 渐变 + 星空；`FogExp2` 随夜晚加重。
- 发光：UnrealBloom（阈值/强度在 `SceneRig` 中按画质档位调整）。
- 碰撞：建筑轮廓按网格哈希分桶，车辆以圆形与多边形做 push-out；赛道外判定 `offRoad` 降低抓地，不存在空气墙。
- 昼夜：`setTime(hour)` 统一驱动太阳/半球光/环境光/曝光/雾/路灯/车灯/窗灯；夜间车灯为两盏 `SpotLight`（不投影，保性能）。

### 3.5 画质档位

`quality` 设置项：`high / balanced / perf`，影响：

- renderer pixelRatio 上限（2 / 1.5 / 1）；
- 阴影贴图尺寸与是否启用 Bloom；
- 树木与路灯的实例数量（由场景构建时按档位筛选）。

---

## 4. 车辆、物理与计时

### 4.1 车辆数据（`src/data/cars.ts`）

| 车 | 类型 | 极速 | 加速 | 操控 | 质量 |
| --- | --- | --- | --- | --- | --- |
| 逐风 GT | GT 跑车 | 308 km/h | 8.4 | 8.8 | 1480 kg |
| 溪源 RS | WRC 拉力 | 282 km/h | 8.1 | 9.5 | 1320 kg |
| 玑衡 EV | 纯电超跑 | 336 km/h | 9.5 | 8.1 | 1650 kg |

车模为 `carMesh.ts` 程序化建模（车身、座舱、尾翼、轮毂、灯组、刹车灯），按 `body` 类型区分 coupe / rally / hyper 轮廓；无第三方模型授权问题。

### 4.2 物理（`src/game/car.ts`）

- 固定子步积分；纵向：油门曲线随速度衰减、氮气 +16% 极速与额外推力、刹车 26 m/s²、滚阻与风阻。
- 横向：速度敏感转向锁角 `steerLimit = 0.44 - speedRatio * 0.355`，转向速率随 handling 提升；高速时转向明显变钝，满足「左右灵敏度不能太高」。
- 侧滑/漂移：手刹降低后轮抓地，漂移时轮胎烟与音效联动。
- 赛道外：额外滚阻，最高速下降。
- 建筑碰撞：最近轮廓边 push-out，同时消去法向速度分量。

### 4.3 计时与 AI

- 圈速按赛道弧长 `s` 的跨越检测（处理回绕），只有完整经过起终点才计圈。
- AI：pure pursuit 前视点 + 弯道曲率限速 + 随机走线偏移 + 难度基准（轻松 0.46 / 标准 0.64 / 硬核 0.84，带 ±0.06 随机）。
- 发车位：玩家固定第 3 位（`playerIdx = min(2, total-1)`），AI 名字从池中洗牌后不重复分配。

---

## 5. 联机

### 5.1 局域网（`server/lan.mjs`）

- `GET /rooms` 房间列表；`POST /rooms` 创建；`WS /ws` 房间内实时通信。
- 房主权威：创建者写入 `hostId`；只有 `hostId` 能发车；房主离开后自动移交给第一位剩余玩家。
- 协议消息：`join / ready / state / start / progress / chat`。
- 发车后客户端约每 220 ms（≈4.5 Hz）上报一次 `s`（赛道弧长）与圈数；本地把远端玩家画成半透明幽灵车，按弧长做指数平滑插值（`1 - exp(-dt*7)`），不参与物理碰撞。
- 真人占位后，AI 数量 = `max(0, min(7, room.max - max(1, players)))`，即 8 人房 2 个真人时补 6 个 AI。

### 5.2 在线（Worker + Durable Objects）

| 路由 | 说明 |
| --- | --- |
| `GET /api/rooms` | 房间目录（RoomDirectory DO） |
| `POST /api/rooms` | 创建房间并初始化 RoomHub |
| `GET /api/rooms/:id/ws` | WebSocket 升级到对应 RoomHub |
| `GET /api/scores?map=&car=` | 排行榜（Leaderboard DO，按地图+车型分组） |
| `POST /api/scores` | 提交成绩 |
| `GET /health` | 健康检查 |

RoomDirectory 的 `/touch` 由 RoomHub 在加入/离开时调用，用于同步人数与房主；人数归零即删除房间，避免目录残留。

### 5.3 排行榜降级

`src/net/scores.ts` 的所有远端请求都带 `AbortSignal.timeout(2500)`。Worker 不可达时自动回退本地榜（localStorage），不会阻塞结算页跳转。当前线上部署版本早于 `/api/scores` 上线，因此现阶段线上榜会 404，属已知问题，见第 8 节。

---

## 6. 云端部署

推荐使用根目录的 `deploy.bat`（GBK 编码，双击中文不乱码）：

| 命令 | 作用 |
| --- | --- |
| `deploy.bat` / `deploy.bat worker` | `npm run build` → `wrangler deploy` → 健康检查 |
| `deploy.bat login` | `wrangler login`，凭证过期时先执行 |
| `deploy.bat check` | 只读检查 `/health` 与 `/api/scores`（Invoke-WebRequest 走系统代理） |
| `deploy.bat pages` | 构建并 `wrangler pages deploy dist`（项目 `qishan-racer`） |
| `deploy.bat all` | Worker + 前端 Pages |

Worker 部署失败且疑似未登录时，脚本会提示直接在原窗口重新登录并重试。部署完成后健康检查必须同时满足：

- `GET https://ranking.racer.828696.xyz/health` → 200
- `GET https://ranking.racer.828696.xyz/api/scores?map=fjnu&car=gt` → 200（返回旧构建的 404 会被标红提示）

手动等价命令：

```bash
npx wrangler login
npm run worker:deploy        # 等价于 npm run build && wrangler deploy --config worker/wrangler.toml
```

`worker/wrangler.toml` 已包含 3 个 Durable Object 绑定（`ROOMS` / `HUB` / `BOARD`）与 `v1` migration。自定义域 `ranking.racer.828696.xyz` 需在 Cloudflare 控制台绑定到 Worker；也可取消 `routes` 注释用 zone route。

前端默认请求 `https://ranking.racer.828696.xyz`，可用环境变量 `VITE_ONLINE_URL` 指向本地 `wrangler dev`。

---

## 7. 验证记录（实机）

环境：Windows 11，系统 Edge（headless，真实 GPU：Intel D3D11，16× 各向异性），Puppeteer-core；开发服务器 5178 + 局域网服务 8787。

| 项目 | 结果 |
| --- | --- |
| 首页渲染、艺术图、最佳成绩 | 通过 |
| 地图选择（3 条赛道、夜间/反向缩略图） | 通过 |
| 车库 3 台车、旋转展示 | 通过 |
| 设置（画质/时间/音量/AI 数量/难度/圈数） | 通过，写入 localStorage |
| 发车 → 倒计时 → HUD → 圈速/排名/小地图 | 通过 |
| 冲线 → 结算页（P2、总成绩、最佳圈）→ 排行榜 | 通过；排行页显示本地成绩 |
| 夜间赛道：星空、路灯、车灯、窗灯 | 通过 |
| 生产构建 + preview（含 LAN 代理） | 通过，`/api/rooms` 200 |
| 局域网双浏览器：建房 → 加入 → 准备 → 发车 | 通过；7 名车手（含 1 台远端幽灵车），双方均进入比赛 |
| Worker 本地 `wrangler dev`：建房/加入/离开/排行榜 | 通过；目录人数 2→1→删除 |
| 线上 `/api/rooms` | 200 |
| 线上 `/api/scores` | 404（旧版本，见第 8 节） |

截图（`docs/screenshots/`）：

| 文件 | 内容 |
| --- | --- |
| `01-home.png` | 首页 |
| `02-map-select.png` | 地图选择 |
| `03-map-night.png` | 夜间赛道选中 |
| `04-garage.png` | 车库 |
| `05-settings.png` | 设置 |
| `06-race-day.png` | 白天比赛（追尾视角） |
| `07-aerial.png` | 赛道与星槎桥航拍视角 |
| `08-race-night.png` | 夜间比赛（车灯与路灯） |
| `09-results.png` | 结算 |
| `10-ranking.png` | 排行榜（本地回退） |
| `11-lan-room.png` | 局域网双人房间 |

复现验证的方法：开发模式会在 `window` 上暴露 `__race`（仅 `import.meta.env.DEV`），可用无头浏览器在发车后设置相机、推进时间或强制冲线；生产构建不包含该入口。

---

## 8. 已知限制与待办

1. **线上 Worker 版本过期**：`/api/rooms` 正常、`/api/scores` 404，说明线上是排行榜接口上线前的构建。需要 Cloudflare 重新登录后执行 `npm run worker:deploy`。当前机器 wrangler OAuth 已过期（`npx wrangler whoami` 报 401/400），且没有配置 `CLOUDFLARE_API_TOKEN`，所以这一步必须由有账号权限的人手动完成。
2. **画质边界**：卫星底图约 0.76 m/texel，近处地面会变模糊；建筑为实测轮廓拉伸 + 程序化窗格，不是摄影测量模型；树木为低模实例。若要继续提升，优先换 3D Tiles/倾斜摄影或对重点建筑单独建模。
3. **车模与音效**：车辆为程序化建模，音效为 WebAudio 实时合成；未使用 GitHub 的 GLB 车模与采样音频（授权与体积权衡）。如需替换，`CarMesh` 与 `AudioEngine` 均有清晰接口。
4. **联机同步模型**：远端玩家是弧长插值的幽灵车，不做物理对撞与回滚；适合休闲联机，不适合强竞技。
5. **成绩可信度**：排行榜由客户端上报，未做服务端回放校验，存在作弊空间。
6. **移动端**：`Input` 预留了 `touch` 状态，但界面尚未提供触屏按钮，当前以键盘操作为主。
7. **`worker/.wrangler/`** 是本地调试状态（SQLite），交付时可删除，不影响部署。

---

## 9. 安全与合规约束（沿用需求原文）

- 高德/任何地图 API key 只允许存在于离线烘焙脚本的运行参数或本机环境变量中，**不得进入** `src/`、`dist/`、`worker/` 或任何客户端产物。已对 `dist/` 做关键字扫描，无泄露（仅有 Three.js 的 `alphamap` 误匹配）。
- 临时文件统一放项目 `.tmp/`，避免写 C 盘。
- 未实现自动关机逻辑，也不应添加。

---

## 10. 素材许可

- 建筑 SHP：`GISerDaiShaoqing/3dmodelFJNU`，MIT License（`data/refs-fjnu/LICENSE`）。
- 道路/桥：OpenStreetMap 贡献者，ODbL。
- 卫星影像：Esri World Imagery，仅用于本项目离线贴图，再分发需遵守 Esri 条款。
- 其余代码、车模、UI、音效均为本项目原创。
